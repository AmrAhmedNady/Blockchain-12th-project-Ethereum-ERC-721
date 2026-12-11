// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IGearLoop {
    function rent(uint256 tokenId, uint256 numDays) external payable;
    function returnGear(uint256 tokenId) external;
    function withdraw() external;
}

/**
 * @dev Test-only renter that tries to re-enter withdraw() when it receives ETH.
 */
contract MaliciousRenter {
    IGearLoop public immutable market;
    bool public attack;
    uint256 public reentryAttempts;

    constructor(address market_) {
        market = IGearLoop(market_);
    }

    function rentGear(uint256 tokenId, uint256 numDays) external payable {
        market.rent{value: msg.value}(tokenId, numDays);
    }

    function giveBack(uint256 tokenId) external {
        market.returnGear(tokenId);
    }

    function pullFunds(bool withAttack) external {
        attack = withAttack;
        market.withdraw();
    }

    receive() external payable {
        if (attack) {
            reentryAttempts++;
            attack = false;
            market.withdraw();
        }
    }
}
