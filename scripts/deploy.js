const fs = require("fs");
const path = require("path");
const hre = require("hardhat");
const { ethers, network } = hre;

const eth = (v) => ethers.parseEther(v);

function metadataURI(name, category, description) {
  const json = JSON.stringify({
    name,
    description,
    attributes: [{ trait_type: "Category", value: category }],
  });
  return `data:application/json;base64,${Buffer.from(json).toString("base64")}`;
}

const SAMPLE_GEAR = [
  // [ownerIndex, name, category, description, dailyRate, deposit, maxDays]
  [1, "Sony A7 IV Mirrorless Kit", "Camera", "Full-frame body with 28-70mm lens, 2 batteries and a 128GB card.", "0.004", "0.05", 14],
  [1, "DJI Mini 4 Pro Drone", "Drone", "Under-249g drone with RC2 controller and 3 batteries. Fly responsibly.", "0.006", "0.08", 7],
  [1, "Rode Wireless PRO Mic Set", "Audio", "Dual-channel wireless lavalier kit with 32-bit float recording.", "0.002", "0.02", 21],
  [3, "Rigol DHO924S Oscilloscope", "Electronics", "4-channel 250MHz scope with probes. Perfect for embedded labs.", "0.003", "0.04", 30],
  [3, "Meta Quest 3 VR Headset", "VR / AR", "512GB headset with Elite strap and carrying case.", "0.005", "0.06", 10],
  [3, "Bambu Lab P1S 3D Printer", "Fabrication", "Enclosed CoreXY printer, 1kg PLA spool included.", "0.008", "0.1", 14],
  [1, "NVIDIA Jetson Orin Nano Kit", "Compute", "Edge-AI developer kit with 8GB RAM and NVMe SSD.", "0.003", "0.03", 30],
  [3, "Godox AD200 Pro Flash Pair", "Lighting", "Two pocket strobes with trigger and softboxes.", "0.002", "0.025", 14],
];

async function main() {
  const signers = await ethers.getSigners();
  const deployer = signers[0];
  console.log(`Deploying GearLoop to "${network.name}" with ${deployer.address}`);

  const GearLoop = await ethers.getContractFactory("GearLoop");
  const market = await GearLoop.deploy();
  await market.waitForDeployment();
  const deployReceipt = await market.deploymentTransaction().wait();
  const address = await market.getAddress();
  console.log(`GearLoop deployed at ${address} (block ${deployReceipt.blockNumber})`);

  const isLocal = ["hardhat", "localhost"].includes(network.name);
  if (isLocal && signers.length >= 4) {
    const [, alice, bob, carol] = signers;
    console.log("\nSeeding marketplace (local network)...");
    console.log(`  Platform admin : ${deployer.address}`);
    console.log(`  Alice (owner)  : ${alice.address}`);
    console.log(`  Bob (renter)   : ${bob.address}`);
    console.log(`  Carol (owner)  : ${carol.address}`);

    for (const [idx, name, category, description, rate, deposit, maxDays] of SAMPLE_GEAR) {
      const owner = signers[idx];
      await (
        await market
          .connect(owner)
          .mintGear(name, category, metadataURI(name, category, description), eth(rate), eth(deposit), maxDays)
      ).wait();
      console.log(`  Minted "${name}" for ${idx === 1 ? "Alice" : "Carol"}`);
    }

    const rentFor = async (who, tokenId, days) => {
      const [, , total] = await market.quoteRent(tokenId, days);
      await (await market.connect(who).rent(tokenId, days, { value: total })).wait();
    };

    // 1. Completed rental so Alice has earnings and Bob has history
    await rentFor(bob, 3, 2);
    await (await market.connect(bob).returnGear(3)).wait();
    await (await market.connect(alice).confirmReturn(3, 0)).wait();
    // 2. Active rentals
    await rentFor(bob, 1, 5);
    await rentFor(alice, 4, 3);
    // 3. Returned and waiting for Carol's inspection
    await rentFor(bob, 5, 2);
    await (await market.connect(bob).returnGear(5)).wait();
    // 4. Damage claim disputed by Bob -> waits for platform admin
    await rentFor(bob, 6, 3);
    await (await market.connect(bob).returnGear(6)).wait();
    await (await market.connect(carol).confirmReturn(6, eth("0.03"))).wait();
    await (await market.connect(bob).disputeClaim(6)).wait();
    // 5. Unlisted item
    await (await market.connect(carol).updateListing(8, eth("0.002"), eth("0.025"), 14, false)).wait();
    console.log("  Seeded: 1 settled rental, 2 active rentals, 1 awaiting inspection, 1 open dispute, 1 unlisted item");
  }

  const artifact = await hre.artifacts.readArtifact("GearLoop");
  const outDir = path.join(__dirname, "..", "frontend", "src", "abi");
  fs.mkdirSync(outDir, { recursive: true });

  fs.writeFileSync(
    path.join(outDir, "GearLoop.json"),
    JSON.stringify(
      {
        abi: artifact.abi,
        network: network.name,
        chainId: Number((await ethers.provider.getNetwork()).chainId),
        address,
        deployBlock: deployReceipt.blockNumber,
        deployer: deployer.address,
        deployedAt: new Date().toISOString(),
      },
      null,
      2
    )
  );
  console.log("\nExported ABI & deployment info to frontend/src/abi/GearLoop.json");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
