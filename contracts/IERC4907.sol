// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title ERC-4907: Rental NFT, an extension of ERC-721
 * @dev https://eips.ethereum.org/EIPS/eip-4907
 *      Adds a time-limited "user" role that is separate from the NFT owner.
 */
interface IERC4907 {
    /// @notice Emitted when the `user` of an NFT or its `expires` changes.
    event UpdateUser(uint256 indexed tokenId, address indexed user, uint64 expires);

    /// @notice Set the user and expiry of an NFT.
    function setUser(uint256 tokenId, address user, uint64 expires) external;

    /// @notice Current user of an NFT, or the zero address if there is none / it expired.
    function userOf(uint256 tokenId) external view returns (address);

    /// @notice UNIX timestamp at which the current user's rights end.
    function userExpires(uint256 tokenId) external view returns (uint256);
}
