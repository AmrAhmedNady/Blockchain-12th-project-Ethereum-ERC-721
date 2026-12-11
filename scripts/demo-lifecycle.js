const { ethers } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");

const STATUS = ["None", "Active", "Returned", "Claimed", "Disputed"];
const fmt = (wei) => `${ethers.formatEther(wei)} ETH`;

async function main() {
  const [admin, owner, renter, stranger] = await ethers.getSigners();
  const names = new Map([
    [admin.address, "Admin"],
    [owner.address, "Owner"],
    [renter.address, "Renter"],
    [stranger.address, "Stranger"],
    [ethers.ZeroAddress, "—"],
  ]);
  const who = (a) => names.get(a) || a;

  const F = await ethers.getContractFactory("GearLoop");
  const market = await F.deploy();
  await market.waitForDeployment();
  console.log("=== GearLoop rental lifecycle (ERC-721 + ERC-4907) ===");
  console.log(`Contract: ${await market.getAddress()}\n`);

  const show = async (step) => {
    const v = await market.getGear(1);
    console.log(step);
    console.log(
      `   ownerOf=${who(v.owner)}  userOf=${who(v.currentUser)}  rental=${STATUS[Number(v.rental.status)]}` +
        `  lateFee=${fmt(v.rental.lateFee)}  claim=${fmt(v.rental.claimAmount)}`
    );
    console.log(
      `   escrow=${fmt(await market.totalEscrowed())}  owed(owner)=${fmt(await market.pendingWithdrawals(owner.address))}` +
        `  owed(renter)=${fmt(await market.pendingWithdrawals(renter.address))}  fees=${fmt(await market.accruedFees())}\n`
    );
  };

  const tryTx = async (label, p) => {
    try {
      await (await p).wait();
      console.log(`   !! ${label} unexpectedly succeeded`);
    } catch (e) {
      const msg = String(e.message || e);
      const reason =
        msg.match(/reason string '([^']+)'/)?.[1] || msg.match(/custom error '([^'(]+)/)?.[1] || msg.split("\n")[0];
      console.log(`   x ${label} -> rejected: "${reason}"`);
    }
  };

  await (
    await market
      .connect(owner)
      .mintGear("Sony A7 IV", "Camera", "", ethers.parseEther("0.01"), ethers.parseEther("0.1"), 14)
  ).wait();
  await show("1. Owner minted gear NFT #1 (0.01 ETH/day, 0.1 ETH deposit)");

  const [, , total] = await market.quoteRent(1, 3);
  await tryTx("Admin tries to rent (separation of duties)", market.connect(admin).rent(1, 3, { value: total }));
  await tryTx("Renter underpays", market.connect(renter).rent(1, 3, { value: total - 1n }));
  await (await market.connect(renter).rent(1, 3, { value: total })).wait();
  await show(`2. Renter paid ${fmt(total)} for 3 days -> becomes ERC-4907 user, owner keeps NFT`);

  await tryTx("Owner tries to sell NFT mid-rental", market.connect(owner).transferFrom(owner.address, stranger.address, 1));
  await tryTx("Stranger tries to return it", market.connect(stranger).returnGear(1));

  await time.increase(3 * 86400 + 3600);
  await show("3. 3 days + 1 hour later: userOf expired automatically");

  await (await market.connect(renter).returnGear(1)).wait();
  await show("4. Renter returned 1h late -> 1 day late fee reserved from deposit");

  await (await market.connect(owner).confirmReturn(1, ethers.parseEther("0.03"))).wait();
  await show("5. Owner inspected and claimed 0.03 ETH for a scratched lens");

  await (await market.connect(renter).disputeClaim(1)).wait();
  await show("6. Renter disputed the claim");

  await tryTx("Owner tries to resolve own dispute", market.connect(owner).resolveDispute(1, 0));
  await (await market.connect(admin).resolveDispute(1, ethers.parseEther("0.01"))).wait();
  await show("7. Platform admin awarded the owner 0.01 ETH -> rental settled");

  await (await market.connect(renter).withdraw()).wait();
  await (await market.connect(owner).withdraw()).wait();
  await show("8. Both parties withdrew their balances");

  const rep = await market.getReputation(renter.address);
  console.log(
    `Renter reputation: completed=${rep.completed} late=${rep.late} damageClaims=${rep.damageClaims} defaults=${rep.defaults}`
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
