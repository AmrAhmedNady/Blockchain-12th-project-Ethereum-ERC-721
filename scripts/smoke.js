const hre = require("hardhat");
const info = require("../frontend/src/abi/GearLoop.json");

const STATUS = ["None", "Active", "Returned", "Claimed", "Disputed"];

async function main() {
  const market = await hre.ethers.getContractAt("GearLoop", info.address);
  const all = await market.getAllGear();
  for (const v of all) {
    console.log(
      `#${v.tokenId} ${v.gear.name.padEnd(30)} owner=${v.owner.slice(0, 8)} listed=${v.gear.listed} status=${STATUS[Number(v.rental.status)]} user=${v.currentUser.slice(0, 8)}`
    );
  }
  const bal = await hre.ethers.provider.getBalance(info.address);
  const owed = (await market.totalEscrowed()) + (await market.totalPending()) + (await market.accruedFees());
  console.log(`balance=${hre.ethers.formatEther(bal)} owed=${hre.ethers.formatEther(owed)} solvent=${bal === owed}`);
  console.log(`events since deploy: ${(await hre.ethers.provider.getLogs({ address: info.address, fromBlock: info.deployBlock })).length}`);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
