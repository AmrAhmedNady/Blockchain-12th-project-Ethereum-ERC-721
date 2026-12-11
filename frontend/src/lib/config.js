import artifact from "../abi/GearLoop.json";

const DEFAULT_RPC = {
  31337: "http://127.0.0.1:8545",
  11155111: "https://ethereum-sepolia-rpc.publicnode.com",
};

const EXPLORERS = {
  11155111: "https://sepolia.etherscan.io",
};

export const ABI = artifact.abi;
export const CONTRACT_ADDRESS = artifact.address;
export const CHAIN_ID = artifact.chainId;
export const DEPLOY_BLOCK = Number(artifact.deployBlock ?? 0);
export const NETWORK_LABEL = CHAIN_ID === 31337 ? "Hardhat Local" : CHAIN_ID === 11155111 ? "Sepolia" : artifact.network;
export const RPC_URL = import.meta.env.VITE_RPC_URL || DEFAULT_RPC[CHAIN_ID] || "";
export const EXPLORER = EXPLORERS[CHAIN_ID] || null;
export const IS_LOCAL = CHAIN_ID === 31337;

export const POLL_MS = 8000;
export const INSPECTION_PERIOD = 3 * 86400;
export const GRACE_PERIOD = 2 * 86400;

export const CATEGORIES = [
  "Camera",
  "Drone",
  "Audio",
  "Lighting",
  "Electronics",
  "Compute",
  "VR / AR",
  "Fabrication",
  "Tools",
  "Other",
];

export const CHAIN_PARAMS =
  CHAIN_ID === 31337
    ? {
        chainId: "0x7a69",
        chainName: "Hardhat Local",
        rpcUrls: [DEFAULT_RPC[31337]],
        nativeCurrency: { name: "ETH", symbol: "ETH", decimals: 18 },
      }
    : {
        chainId: "0xaa36a7",
        chainName: "Sepolia",
        rpcUrls: [DEFAULT_RPC[11155111]],
        nativeCurrency: { name: "SepoliaETH", symbol: "ETH", decimals: 18 },
        blockExplorerUrls: [EXPLORERS[11155111]],
      };

export const txUrl = (hash) => (EXPLORER && hash ? `${EXPLORER}/tx/${hash}` : null);
export const addressUrl = (addr) => (EXPLORER && addr ? `${EXPLORER}/address/${addr}` : null);
export const nftUrl = (id) => (EXPLORER ? `${EXPLORER}/nft/${CONTRACT_ADDRESS}/${id}` : null);
