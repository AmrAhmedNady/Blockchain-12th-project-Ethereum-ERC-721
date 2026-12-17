const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time, loadFixture } = require("@nomicfoundation/hardhat-network-helpers");

const DAY = 24 * 60 * 60;
const eth = (v) => ethers.parseEther(v);
const RATE = eth("0.01");
const DEPOSIT = eth("0.1");
const Status = { None: 0n, Active: 1n, Returned: 2n, Claimed: 3n, Disputed: 4n };

async function deployFixture() {
  const [admin, alice, bob, carol] = await ethers.getSigners();
  const F = await ethers.getContractFactory("GearLoop");
  const market = await F.deploy();
  await market.waitForDeployment();
  return { market, admin, alice, bob, carol };
}

// alice owns token #1 (camera) and #2 (drone); nothing rented yet
async function listedFixture() {
  const ctx = await deployFixture();
  const { market, alice } = ctx;
  await market.connect(alice).mintGear("Sony A7 IV", "Camera", "ipfs://cam", RATE, DEPOSIT, 14);
  await market.connect(alice).mintGear("DJI Mini 4", "Drone", "", eth("0.02"), eth("0.2"), 7);
  return ctx;
}

// bob rents #1 for 3 days
async function rentedFixture() {
  const ctx = await listedFixture();
  await ctx.market.connect(ctx.bob).rent(1, 3, { value: RATE * 3n + DEPOSIT });
  return ctx;
}

async function expectSolvent(market) {
  const bal = await ethers.provider.getBalance(await market.getAddress());
  const owed = (await market.totalEscrowed()) + (await market.totalPending()) + (await market.accruedFees());
  expect(bal).to.equal(owed);
}

describe("GearLoop", function () {
  describe("Deployment & interfaces", function () {
    it("sets metadata, admin and default fee; supports ERC-721, metadata and ERC-4907", async function () {
      const { market, admin } = await loadFixture(deployFixture);
      expect(await market.name()).to.equal("GearLoop Equipment");
      expect(await market.symbol()).to.equal("GEAR");
      expect(await market.owner()).to.equal(admin.address);
      expect(await market.platformFeeBps()).to.equal(250n);
      expect(await market.supportsInterface("0x80ac58cd")).to.equal(true); // ERC-721
      expect(await market.supportsInterface("0x5b5e139f")).to.equal(true); // ERC-721 Metadata
      expect(await market.supportsInterface("0xad092b5c")).to.equal(true); // ERC-4907
      expect(await market.supportsInterface("0xffffffff")).to.equal(false);
    });
  });

  describe("Minting gear NFTs", function () {
    it("any user can mint their own gear; NFT goes to the caller", async function () {
      const { market, alice } = await loadFixture(deployFixture);
      await expect(market.connect(alice).mintGear("Sony A7 IV", "Camera", "ipfs://cam", RATE, DEPOSIT, 14))
        .to.emit(market, "GearMinted")
        .withArgs(1, alice.address, "Sony A7 IV", "Camera", RATE, DEPOSIT, 14)
        .and.to.emit(market, "Transfer")
        .withArgs(ethers.ZeroAddress, alice.address, 1);

      expect(await market.ownerOf(1)).to.equal(alice.address);
      expect(await market.balanceOf(alice.address)).to.equal(1n);
      expect(await market.tokenURI(1)).to.equal("ipfs://cam");
      const v = await market.getGear(1);
      expect(v.owner).to.equal(alice.address);
      expect(v.gear.listed).to.equal(true);
      expect(v.rental.status).to.equal(Status.None);
    });

    it("validates name, category, rate and max days", async function () {
      const { market, alice } = await loadFixture(deployFixture);
      const m = market.connect(alice);
      await expect(m.mintGear("", "Camera", "", RATE, 0, 7)).to.be.revertedWith("Name must be 1-64 bytes");
      await expect(m.mintGear("x".repeat(65), "Camera", "", RATE, 0, 7)).to.be.revertedWith("Name must be 1-64 bytes");
      await expect(m.mintGear("Cam", "", "", RATE, 0, 7)).to.be.revertedWith("Category must be 1-32 bytes");
      await expect(m.mintGear("Cam", "Camera", "", 0, 0, 7)).to.be.revertedWith("Daily rate must be positive");
      await expect(m.mintGear("Cam", "Camera", "", RATE, 0, 0)).to.be.revertedWith("Max days must be 1-90");
      await expect(m.mintGear("Cam", "Camera", "", RATE, 0, 91)).to.be.revertedWith("Max days must be 1-90");
    });

    it("cannot mint while the marketplace is paused", async function () {
      const { market, alice } = await loadFixture(deployFixture);
      await market.pause();
      await expect(
        market.connect(alice).mintGear("Cam", "Camera", "", RATE, 0, 7)
      ).to.be.revertedWithCustomError(market, "EnforcedPause");
    });
  });

  describe("Managing listings", function () {
    it("owner can update terms and unlist; unlisted gear cannot be rented", async function () {
      const { market, alice, bob } = await loadFixture(listedFixture);
      await expect(market.connect(alice).updateListing(1, eth("0.02"), eth("0.3"), 30, false))
        .to.emit(market, "ListingUpdated")
        .withArgs(1, eth("0.02"), eth("0.3"), 30, false);
      const g = (await market.getGear(1)).gear;
      expect(g.dailyRate).to.equal(eth("0.02"));
      expect(g.listed).to.equal(false);
      await expect(market.connect(bob).rent(1, 1, { value: eth("0.32") })).to.be.revertedWith("Gear is not listed");
    });

    it("only the owner can update the listing or token URI", async function () {
      const { market, bob } = await loadFixture(listedFixture);
      await expect(market.connect(bob).updateListing(1, RATE, DEPOSIT, 7, true)).to.be.revertedWith(
        "Not the gear owner"
      );
      await expect(market.connect(bob).updateTokenURI(1, "ipfs://x")).to.be.revertedWith("Not the gear owner");
    });

    it("terms and token URI cannot change during a rental", async function () {
      const { market, alice } = await loadFixture(rentedFixture);
      await expect(market.connect(alice).updateListing(1, RATE, 0, 7, true)).to.be.revertedWith(
        "Gear is in an active rental"
      );
      await expect(market.connect(alice).updateTokenURI(1, "ipfs://tampered")).to.be.revertedWith(
        "Gear is in an active rental"
      );
    });
  });

  describe("Renting (ERC-4907 user role)", function () {
    it("renter pays rent + deposit into escrow and becomes the ERC-4907 user; owner keeps the NFT", async function () {
      const { market, alice, bob } = await loadFixture(listedFixture);
      const value = RATE * 3n + DEPOSIT;

      const tx = market.connect(bob).rent(1, 3, { value });
      await expect(tx).to.emit(market, "GearRented").and.to.emit(market, "UpdateUser");
      await expect(tx).to.changeEtherBalances([bob, market], [-value, value]);

      expect(await market.ownerOf(1)).to.equal(alice.address);
      expect(await market.userOf(1)).to.equal(bob.address);
      const v = await market.getGear(1);
      expect(v.rental.status).to.equal(Status.Active);
      expect(v.rental.renter).to.equal(bob.address);
      expect(v.rental.endsAt - v.rental.startedAt).to.equal(BigInt(3 * DAY));
      expect(await market.userExpires(1)).to.equal(v.rental.endsAt);
      expect(v.gear.timesRented).to.equal(1n);
      expect(await market.totalEscrowed()).to.equal(value);
    });

    it("quoteRent returns the exact amount to send", async function () {
      const { market } = await loadFixture(listedFixture);
      const [rentDue, deposit, total] = await market.quoteRent(1, 5);
      expect(rentDue).to.equal(RATE * 5n);
      expect(deposit).to.equal(DEPOSIT);
      expect(total).to.equal(RATE * 5n + DEPOSIT);
    });

    it("rejects wrong payment, invalid duration, self-rental and double-rental", async function () {
      const { market, alice, bob, carol } = await loadFixture(listedFixture);
      await expect(market.connect(bob).rent(1, 3, { value: RATE * 3n })).to.be.revertedWith("Incorrect payment");
      await expect(market.connect(bob).rent(1, 3, { value: RATE * 4n + DEPOSIT })).to.be.revertedWith(
        "Incorrect payment"
      );
      await expect(market.connect(bob).rent(1, 0, { value: DEPOSIT })).to.be.revertedWith("Invalid rental duration");
      await expect(market.connect(bob).rent(1, 15, { value: RATE * 15n + DEPOSIT })).to.be.revertedWith(
        "Invalid rental duration"
      );
      await expect(market.connect(alice).rent(1, 1, { value: RATE + DEPOSIT })).to.be.revertedWith(
        "Owner cannot rent own gear"
      );
      await market.connect(bob).rent(1, 1, { value: RATE + DEPOSIT });
      await expect(market.connect(carol).rent(1, 1, { value: RATE + DEPOSIT })).to.be.revertedWith(
        "Gear is already rented"
      );
    });

    it("rejects renting non-existent, blocked gear or while paused", async function () {
      const { market, bob } = await loadFixture(listedFixture);
      await expect(market.connect(bob).rent(99, 1, { value: RATE })).to.be.revertedWithCustomError(
        market,
        "ERC721NonexistentToken"
      );
      await market.setGearBlocked(1, true);
      await expect(market.connect(bob).rent(1, 1, { value: RATE + DEPOSIT })).to.be.revertedWith(
        "Gear is blocked by moderation"
      );
      await market.setGearBlocked(1, false);
      await market.pause();
      await expect(market.connect(bob).rent(1, 1, { value: RATE + DEPOSIT })).to.be.revertedWithCustomError(
        market,
        "EnforcedPause"
      );
      await market.unpause();
      await market.connect(bob).rent(1, 1, { value: RATE + DEPOSIT });
    });

    it("userOf expires automatically at the end of the rental", async function () {
      const { market, bob } = await loadFixture(rentedFixture);
      expect(await market.userOf(1)).to.equal(bob.address);
      await time.increase(3 * DAY + 1);
      expect(await market.userOf(1)).to.equal(ethers.ZeroAddress);
    });

    it("setUser cannot bypass the paid rental flow", async function () {
      const { market, alice, bob } = await loadFixture(listedFixture);
      await expect(market.connect(alice).setUser(1, bob.address, 9999999999)).to.be.revertedWith(
        "Users are assigned through rent()"
      );
    });
  });

  describe("Return & settlement", function () {
    it("clean return: renter gets the deposit back, owner gets rent minus platform fee", async function () {
      const { market, alice, bob } = await loadFixture(rentedFixture);
      await expect(market.connect(bob).returnGear(1))
        .to.emit(market, "GearReturned")
        .withArgs(1, bob.address, (t) => t > 0n, 0);
      expect(await market.userOf(1)).to.equal(ethers.ZeroAddress);
      expect((await market.getGear(1)).rental.status).to.equal(Status.Returned);

      const rentPaid = RATE * 3n;
      const fee = (rentPaid * 250n) / 10000n;
      await expect(market.connect(alice).confirmReturn(1, 0))
        .to.emit(market, "RentalSettled")
        .withArgs(1, alice.address, bob.address, rentPaid - fee, DEPOSIT, fee);

      expect(await market.pendingWithdrawals(alice.address)).to.equal(rentPaid - fee);
      expect(await market.pendingWithdrawals(bob.address)).to.equal(DEPOSIT);
      expect(await market.accruedFees()).to.equal(fee);
      expect(await market.totalEscrowed()).to.equal(0n);
      expect((await market.getGear(1)).rental.status).to.equal(Status.None);
      expect((await market.getReputation(bob.address)).completed).to.equal(1n);
      await expectSolvent(market);

      await expect(market.connect(bob).withdraw()).to.changeEtherBalances([bob, market], [DEPOSIT, -DEPOSIT]);
      await expect(market.connect(alice).withdraw()).to.emit(market, "Withdrawn").withArgs(alice.address, rentPaid - fee);
      await expect(market.connect(bob).withdraw()).to.be.revertedWith("Nothing to withdraw");
      await expectSolvent(market);
    });

    it("gear can be rented again after settlement", async function () {
      const { market, alice, bob, carol } = await loadFixture(rentedFixture);
      await market.connect(bob).returnGear(1);
      await market.connect(alice).confirmReturn(1, 0);
      await market.connect(carol).rent(1, 2, { value: RATE * 2n + DEPOSIT });
      expect(await market.userOf(1)).to.equal(carol.address);
      expect((await market.getGear(1)).gear.timesRented).to.equal(2n);
    });

    it("late return charges one daily rate per started late day, capped at the deposit", async function () {
      const { market, alice, bob } = await loadFixture(rentedFixture);
      await time.increase(3 * DAY + 1.5 * DAY);
      expect(await market.currentLateFee(1)).to.equal(RATE * 2n);
      await market.connect(bob).returnGear(1);
      expect((await market.getGear(1)).rental.lateFee).to.equal(RATE * 2n);

      await market.connect(alice).confirmReturn(1, 0);
      expect(await market.pendingWithdrawals(bob.address)).to.equal(DEPOSIT - RATE * 2n);
      expect((await market.getReputation(bob.address)).late).to.equal(1n);
      await expectSolvent(market);
    });

    it("late fee never exceeds the deposit and blocks extra claims when deposit is exhausted", async function () {
      const { market, alice, bob } = await loadFixture(rentedFixture);
      await time.increase(3 * DAY + 30 * DAY);
      await market.connect(bob).returnGear(1);
      expect((await market.getGear(1)).rental.lateFee).to.equal(DEPOSIT);
      await expect(market.connect(alice).confirmReturn(1, 1n)).to.be.revertedWith("Claim exceeds deposit");
      await market.connect(alice).confirmReturn(1, 0);
      expect(await market.pendingWithdrawals(bob.address)).to.equal(0n);
      await expectSolvent(market);
    });

    it("supports zero-deposit listings through full rent, late return and settlement", async function () {
      const { market, alice, bob } = await loadFixture(deployFixture);
      await market.connect(alice).mintGear("Tripod", "Camera", "", RATE, 0, 7);
      await market.connect(bob).rent(1, 2, { value: RATE * 2n });
      await time.increase(4 * DAY);
      await market.connect(bob).returnGear(1);
      expect((await market.getGear(1)).rental.lateFee).to.equal(0n);
      await expect(market.connect(alice).confirmReturn(1, 1n)).to.be.revertedWith("Claim exceeds deposit");
      await market.connect(alice).confirmReturn(1, 0);
      expect(await market.pendingWithdrawals(bob.address)).to.equal(0n);
      await expectSolvent(market);
    });

    it("only the renter can return; owner can only confirm returned gear", async function () {
      const { market, alice, carol } = await loadFixture(rentedFixture);
      await expect(market.connect(carol).returnGear(1)).to.be.revertedWith("Only the renter can return");
      await expect(market.connect(alice).confirmReturn(1, 0)).to.be.revertedWith("Gear has not been returned");
      await expect(market.connect(carol).returnGear(2)).to.be.revertedWith("No active rental");
    });
  });

  describe("Damage claims & disputes", function () {
    async function returnedFixture() {
      const ctx = await rentedFixture();
      await ctx.market.connect(ctx.bob).returnGear(1);
      return ctx;
    }

    it("renter accepts a damage claim: claim moves from deposit to owner", async function () {
      const { market, alice, bob } = await loadFixture(returnedFixture);
      const claim = eth("0.04");
      await expect(market.connect(alice).confirmReturn(1, claim))
        .to.emit(market, "DamageClaimed")
        .withArgs(1, alice.address, claim);
      expect((await market.getGear(1)).rental.status).to.equal(Status.Claimed);

      await market.connect(bob).acceptClaim(1);
      const rentPaid = RATE * 3n;
      const fee = (rentPaid * 250n) / 10000n;
      expect(await market.pendingWithdrawals(alice.address)).to.equal(rentPaid - fee + claim);
      expect(await market.pendingWithdrawals(bob.address)).to.equal(DEPOSIT - claim);
      expect((await market.getReputation(bob.address)).damageClaims).to.equal(1n);
      await expectSolvent(market);
    });

    it("claim cannot exceed the deposit and only the owner can file it", async function () {
      const { market, alice, bob } = await loadFixture(returnedFixture);
      await expect(market.connect(alice).confirmReturn(1, DEPOSIT + 1n)).to.be.revertedWith("Claim exceeds deposit");
      await expect(market.connect(bob).confirmReturn(1, 0)).to.be.revertedWith("Not the gear owner");
    });

    it("renter disputes; platform admin resolves with a partial award", async function () {
      const { market, alice, bob } = await loadFixture(returnedFixture);
      await market.connect(alice).confirmReturn(1, eth("0.06"));
      await expect(market.connect(bob).disputeClaim(1)).to.emit(market, "ClaimDisputed").withArgs(1, bob.address);
      expect((await market.getGear(1)).rental.status).to.equal(Status.Disputed);

      await expect(market.resolveDispute(1, eth("0.07"))).to.be.revertedWith("Award exceeds claim");
      await expect(market.connect(alice).resolveDispute(1, 0)).to.be.revertedWithCustomError(
        market,
        "OwnableUnauthorizedAccount"
      );

      await expect(market.resolveDispute(1, eth("0.02")))
        .to.emit(market, "DisputeResolved")
        .withArgs(1, eth("0.02"));
      expect(await market.pendingWithdrawals(bob.address)).to.equal(DEPOSIT - eth("0.02"));
      await expectSolvent(market);
    });

    it("only the renter can answer a claim, and disputes are only possible within the window", async function () {
      const { market, alice, bob, carol } = await loadFixture(returnedFixture);
      await market.connect(alice).confirmReturn(1, eth("0.01"));
      await expect(market.connect(carol).acceptClaim(1)).to.be.revertedWith("Only the renter can respond");
      await expect(market.connect(carol).disputeClaim(1)).to.be.revertedWith("Only the renter can respond");
      await time.increase(3 * DAY + 1);
      await expect(market.connect(bob).disputeClaim(1)).to.be.revertedWith("Response window closed");
      await expect(market.resolveDispute(1, 0)).to.be.revertedWith("No open dispute");
    });
  });

  describe("Deadlines & defaults", function () {
    it("owner who never inspects is overruled after the inspection period", async function () {
      const { market, alice, bob, carol } = await loadFixture(rentedFixture);
      await market.connect(bob).returnGear(1);
      await expect(market.connect(carol).finalizeExpired(1)).to.be.revertedWith("Inspection period not over");
      await time.increase(3 * DAY + 1);
      await expect(market.connect(alice).confirmReturn(1, eth("0.05"))).to.be.revertedWith("Inspection period over");
      await market.connect(carol).finalizeExpired(1);
      expect(await market.pendingWithdrawals(bob.address)).to.equal(DEPOSIT);
    });

    it("renter who ignores a claim loses it after the response window", async function () {
      const { market, alice, bob } = await loadFixture(rentedFixture);
      await market.connect(bob).returnGear(1);
      await market.connect(alice).confirmReturn(1, eth("0.05"));
      await expect(market.finalizeExpired(1)).to.be.revertedWith("Response window not over");
      await time.increase(3 * DAY + 1);
      await market.connect(alice).finalizeExpired(1);
      expect(await market.pendingWithdrawals(bob.address)).to.equal(DEPOSIT - eth("0.05"));
      expect((await market.getReputation(bob.address)).damageClaims).to.equal(1n);
    });

    it("finalizeExpired reverts when nothing is pending", async function () {
      const { market } = await loadFixture(rentedFixture);
      await expect(market.finalizeExpired(1)).to.be.revertedWith("Nothing to finalize");
    });

    it("owner claims the full deposit when gear is never returned", async function () {
      const { market, alice, bob } = await loadFixture(rentedFixture);
      await time.increase(3 * DAY + 1 * DAY);
      await expect(market.connect(alice).claimDefault(1)).to.be.revertedWith("Grace period not over");
      await expect(market.connect(bob).claimDefault(1)).to.be.revertedWith("Not the gear owner");

      await time.increase(1 * DAY + 1);
      const rentPaid = RATE * 3n;
      const fee = (rentPaid * 250n) / 10000n;
      await expect(market.connect(alice).claimDefault(1))
        .to.emit(market, "RentalDefaulted")
        .withArgs(1, alice.address, bob.address, rentPaid - fee + DEPOSIT);

      const v = await market.getGear(1);
      expect(v.rental.status).to.equal(Status.None);
      expect(v.gear.listed).to.equal(false);
      expect(v.currentUser).to.equal(ethers.ZeroAddress);
      expect((await market.getReputation(bob.address)).defaults).to.equal(1n);
      expect(await market.pendingWithdrawals(bob.address)).to.equal(0n);
      await expectSolvent(market);
    });
  });

  describe("NFT ownership rules", function () {
    it("gear cannot be transferred or burned during any rental stage", async function () {
      const { market, alice, bob, carol } = await loadFixture(rentedFixture);
      await expect(market.connect(alice).transferFrom(alice.address, carol.address, 1)).to.be.revertedWith(
        "Gear is in an active rental"
      );
      await market.connect(bob).returnGear(1);
      await expect(market.connect(alice).burnGear(1)).to.be.revertedWith("Gear is in an active rental");
    });

    it("idle gear can be sold (transferred); the new owner receives future rent", async function () {
      const { market, alice, bob, carol } = await loadFixture(listedFixture);
      await market.connect(alice).transferFrom(alice.address, carol.address, 1);
      expect(await market.ownerOf(1)).to.equal(carol.address);

      await market.connect(bob).rent(1, 1, { value: RATE + DEPOSIT });
      await market.connect(bob).returnGear(1);
      await expect(market.connect(alice).confirmReturn(1, 0)).to.be.revertedWith("Not the gear owner");
      await market.connect(carol).confirmReturn(1, 0);
      expect(await market.pendingWithdrawals(carol.address)).to.be.gt(0n);
      expect(await market.pendingWithdrawals(alice.address)).to.equal(0n);
    });

    it("owner can burn idle gear; it disappears from getAllGear", async function () {
      const { market, alice, bob } = await loadFixture(listedFixture);
      expect((await market.getAllGear()).length).to.equal(2);
      await expect(market.connect(bob).burnGear(1)).to.be.revertedWith("Not the gear owner");
      await expect(market.connect(alice).burnGear(1)).to.emit(market, "GearBurned").withArgs(1, alice.address);
      const all = await market.getAllGear();
      expect(all.length).to.equal(1);
      expect(all[0].tokenId).to.equal(2n);
      expect(await market.totalMinted()).to.equal(2n);
      await expect(market.getGear(1)).to.be.revertedWithCustomError(market, "ERC721NonexistentToken");
    });
  });

  describe("Platform administration", function () {
    it("fee is capped at 10% and snapshotted at rent time", async function () {
      const { market, alice, bob } = await loadFixture(rentedFixture);
      await expect(market.setPlatformFee(1001)).to.be.revertedWith("Fee above 10%");
      await expect(market.setPlatformFee(1000)).to.emit(market, "PlatformFeeUpdated").withArgs(250, 1000);

      await market.connect(bob).returnGear(1);
      await market.connect(alice).confirmReturn(1, 0);
      const rentPaid = RATE * 3n;
      expect(await market.accruedFees()).to.equal((rentPaid * 250n) / 10000n); // old fee applied
    });

    it("admin withdraws accrued fees; others cannot", async function () {
      const { market, admin, alice, bob, carol } = await loadFixture(rentedFixture);
      await market.connect(bob).returnGear(1);
      await market.connect(alice).confirmReturn(1, 0);
      const fees = await market.accruedFees();

      await expect(market.connect(alice).withdrawFees(alice.address)).to.be.revertedWithCustomError(
        market,
        "OwnableUnauthorizedAccount"
      );
      await expect(market.withdrawFees(ethers.ZeroAddress)).to.be.revertedWith("Invalid recipient");
      await expect(market.withdrawFees(carol.address)).to.changeEtherBalance(carol, fees);
      await expect(market.withdrawFees(admin.address)).to.be.revertedWith("No fees to withdraw");
      await expectSolvent(market);
    });

    it("only admin can pause, block gear or change fees; renounce is disabled", async function () {
      const { market, alice } = await loadFixture(listedFixture);
      const err = "OwnableUnauthorizedAccount";
      await expect(market.connect(alice).pause()).to.be.revertedWithCustomError(market, err);
      await expect(market.connect(alice).setGearBlocked(1, true)).to.be.revertedWithCustomError(market, err);
      await expect(market.connect(alice).setPlatformFee(0)).to.be.revertedWithCustomError(market, err);
      await expect(market.renounceOwnership()).to.be.revertedWith("Renouncing would strand open disputes");
      await expect(market.setGearBlocked(42, true)).to.be.revertedWithCustomError(market, "ERC721NonexistentToken");
    });

    it("admin duties are separated from marketplace users", async function () {
      const { market, admin, alice, bob, carol } = await loadFixture(rentedFixture);
      const err = "Admin cannot act as a marketplace user";
      await expect(market.mintGear("Cam", "Camera", "", RATE, 0, 7)).to.be.revertedWith(err);
      await expect(market.rent(2, 1, { value: eth("0.02") + eth("0.2") })).to.be.revertedWith(err);
      await expect(market.connect(alice).transferFrom(alice.address, admin.address, 2)).to.be.revertedWith(
        "Admin cannot own gear"
      );

      // the admin role can only move to a neutral account
      const neutral = (await ethers.getSigners())[5];
      await expect(market.transferOwnership(alice.address)).to.be.revertedWith("New admin must not be a marketplace user");
      await expect(market.transferOwnership(bob.address)).to.be.revertedWith("New admin must not be a marketplace user");
      expect(await market.openRentalsOf(bob.address)).to.equal(1n);
      await market.transferOwnership(neutral.address);
      expect(await market.owner()).to.equal(neutral.address);

      // the old admin is now an ordinary user and may rent
      await market.connect(admin).rent(2, 1, { value: eth("0.02") + eth("0.2") });
      await expect(market.connect(carol).setPlatformFee(0)).to.be.revertedWithCustomError(market, "OwnableUnauthorizedAccount");

      await market.connect(bob).returnGear(1);
      await market.connect(alice).confirmReturn(1, 0);
      expect(await market.openRentalsOf(bob.address)).to.equal(0n);
    });

    it("pausing still allows returns, settlements and withdrawals", async function () {
      const { market, alice, bob } = await loadFixture(rentedFixture);
      await market.pause();
      await market.connect(bob).returnGear(1);
      await market.connect(alice).confirmReturn(1, 0);
      await market.connect(bob).withdraw();
    });
  });

  describe("Security", function () {
    it("re-entering withdraw() from a receive hook fails and keeps funds safe", async function () {
      const { market, alice } = await loadFixture(listedFixture);
      const M = await ethers.getContractFactory("MaliciousRenter");
      const attacker = await M.deploy(await market.getAddress());

      await attacker.rentGear(1, 1, { value: RATE + DEPOSIT });
      await attacker.giveBack(1);
      await market.connect(alice).confirmReturn(1, 0);
      expect(await market.pendingWithdrawals(await attacker.getAddress())).to.equal(DEPOSIT);

      await expect(attacker.pullFunds(true)).to.be.revertedWith("ETH transfer failed");
      expect(await market.pendingWithdrawals(await attacker.getAddress())).to.equal(DEPOSIT);

      await attacker.pullFunds(false);
      expect(await market.pendingWithdrawals(await attacker.getAddress())).to.equal(0n);
      await expectSolvent(market);
    });

    it("escrow stays fully backed across many concurrent rentals", async function () {
      const { market, alice, bob, carol } = await loadFixture(listedFixture);
      await market.connect(bob).rent(1, 2, { value: RATE * 2n + DEPOSIT });
      await market.connect(carol).rent(2, 3, { value: eth("0.02") * 3n + eth("0.2") });
      await expectSolvent(market);
      await market.connect(bob).returnGear(1);
      await market.connect(alice).confirmReturn(1, eth("0.03"));
      await market.connect(bob).disputeClaim(1);
      await market.resolveDispute(1, eth("0.01"));
      await time.increase(3 * DAY + 2 * DAY + 1);
      await market.connect(alice).claimDefault(2);
      await expectSolvent(market);
      expect(await market.totalEscrowed()).to.equal(0n);
    });
  });
});
