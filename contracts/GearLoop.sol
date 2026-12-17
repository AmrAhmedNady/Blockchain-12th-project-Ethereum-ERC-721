// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC721/extensions/ERC721URIStorage.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";
import "./IERC4907.sol";

/**
 * @title GearLoop - peer-to-peer equipment rental marketplace on ERC-721
 * @notice Every piece of equipment is an ERC-721 NFT owned by the person who listed it.
 *         Renting uses the ERC-4907 "user" role: the owner keeps the NFT while the renter
 *         receives time-limited usage rights that expire automatically.
 *
 *         Money flow (escrow + pull payments):
 *           rent()           renter pays rent + security deposit into escrow
 *           returnGear()     renter declares the item returned; late fees are computed
 *           confirmReturn()  owner releases the deposit or files a damage claim
 *           acceptClaim() / disputeClaim() -> resolveDispute() by the platform admin
 *           settlement       credits balances; everyone withdraws with withdraw()
 *
 *         Timeouts protect both sides: an owner who never inspects is overruled after
 *         INSPECTION_PERIOD, a renter who never answers a claim loses it after
 *         INSPECTION_PERIOD, and a renter who never returns forfeits the deposit after
 *         GRACE_PERIOD (claimDefault).
 */
contract GearLoop is ERC721URIStorage, IERC4907, Ownable, ReentrancyGuard, Pausable {
    enum RentalStatus {
        None,
        Active,
        Returned,
        Claimed,
        Disputed
    }

    struct Gear {
        string name;
        string category;
        uint256 dailyRate;
        uint256 deposit;
        uint16 maxDays;
        bool listed;
        bool blocked;
        uint32 timesRented;
    }

    struct Rental {
        address renter;
        uint64 startedAt;
        uint64 endsAt;
        uint64 returnedAt;
        uint64 claimedAt;
        uint16 feeBps;
        uint256 rentPaid;
        uint256 deposit;
        uint256 lateFee;
        uint256 claimAmount;
        RentalStatus status;
    }

    struct UserInfo {
        address user;
        uint64 expires;
    }

    struct Reputation {
        uint32 completed;
        uint32 late;
        uint32 damageClaims;
        uint32 defaults;
    }

    struct GearView {
        uint256 tokenId;
        address owner;
        string tokenURI;
        Gear gear;
        Rental rental;
        address currentUser;
        uint64 userExpires;
    }

    uint256 public constant MAX_FEE_BPS = 1000; // 10%
    uint256 public constant MAX_RENTAL_DAYS = 90;
    uint256 public constant INSPECTION_PERIOD = 3 days;
    uint256 public constant GRACE_PERIOD = 2 days;

    uint256 public platformFeeBps = 250; // 2.5%
    uint256 public accruedFees;
    uint256 public totalEscrowed;
    uint256 public totalPending;

    uint256 private _nextTokenId = 1;
    mapping(uint256 => Gear) private _gear;
    mapping(uint256 => Rental) private _rentals;
    mapping(uint256 => UserInfo) private _users;
    mapping(address => Reputation) private _reputation;
    mapping(address => uint256) public pendingWithdrawals;
    /// @notice Rentals (any stage before settlement) where the account is the renter.
    mapping(address => uint256) public openRentalsOf;

    event GearMinted(
        uint256 indexed tokenId,
        address indexed owner,
        string name,
        string category,
        uint256 dailyRate,
        uint256 deposit,
        uint16 maxDays
    );
    event ListingUpdated(uint256 indexed tokenId, uint256 dailyRate, uint256 deposit, uint16 maxDays, bool listed);
    event GearRented(
        uint256 indexed tokenId,
        address indexed renter,
        address indexed owner,
        uint256 numDays,
        uint64 endsAt,
        uint256 rentPaid,
        uint256 deposit
    );
    event GearReturned(uint256 indexed tokenId, address indexed renter, uint64 returnedAt, uint256 lateFee);
    event DamageClaimed(uint256 indexed tokenId, address indexed owner, uint256 amount);
    event ClaimDisputed(uint256 indexed tokenId, address indexed renter);
    event DisputeResolved(uint256 indexed tokenId, uint256 awardedToOwner);
    event RentalSettled(
        uint256 indexed tokenId,
        address indexed owner,
        address indexed renter,
        uint256 toOwner,
        uint256 toRenter,
        uint256 platformFee
    );
    event RentalDefaulted(uint256 indexed tokenId, address indexed owner, address indexed renter, uint256 toOwner);
    event GearBlocked(uint256 indexed tokenId, bool blocked);
    event GearBurned(uint256 indexed tokenId, address indexed owner);
    event Withdrawn(address indexed account, uint256 amount);
    event PlatformFeeUpdated(uint256 oldBps, uint256 newBps);
    event FeesWithdrawn(address indexed to, uint256 amount);

    modifier onlyGearOwner(uint256 tokenId) {
        require(ownerOf(tokenId) == msg.sender, "Not the gear owner");
        _;
    }

    /// @dev The admin arbitrates disputes, so it must never be a party to a rental.
    modifier notAdmin() {
        require(msg.sender != owner(), "Admin cannot act as a marketplace user");
        _;
    }

    constructor() ERC721("GearLoop Equipment", "GEAR") Ownable(msg.sender) {}

    // ------------------------------------------------------------------
    // Gear owners
    // ------------------------------------------------------------------

    function mintGear(
        string calldata name,
        string calldata category,
        string calldata uri,
        uint256 dailyRate,
        uint256 deposit,
        uint16 maxDays
    ) external whenNotPaused notAdmin nonReentrant returns (uint256 tokenId) {
        require(bytes(name).length > 0 && bytes(name).length <= 64, "Name must be 1-64 bytes");
        require(bytes(category).length > 0 && bytes(category).length <= 32, "Category must be 1-32 bytes");
        _validateTerms(dailyRate, maxDays);

        tokenId = _nextTokenId++;
        _gear[tokenId] = Gear({
            name: name,
            category: category,
            dailyRate: dailyRate,
            deposit: deposit,
            maxDays: maxDays,
            listed: true,
            blocked: false,
            timesRented: 0
        });

        _safeMint(msg.sender, tokenId);
        if (bytes(uri).length > 0) {
            _setTokenURI(tokenId, uri);
        }

        emit GearMinted(tokenId, msg.sender, name, category, dailyRate, deposit, maxDays);
    }

    function updateListing(
        uint256 tokenId,
        uint256 dailyRate,
        uint256 deposit,
        uint16 maxDays,
        bool listed
    ) external onlyGearOwner(tokenId) {
        require(_rentals[tokenId].status == RentalStatus.None, "Gear is in an active rental");
        _validateTerms(dailyRate, maxDays);

        Gear storage g = _gear[tokenId];
        g.dailyRate = dailyRate;
        g.deposit = deposit;
        g.maxDays = maxDays;
        g.listed = listed;

        emit ListingUpdated(tokenId, dailyRate, deposit, maxDays, listed);
    }

    function updateTokenURI(uint256 tokenId, string calldata uri) external onlyGearOwner(tokenId) {
        require(_rentals[tokenId].status == RentalStatus.None, "Gear is in an active rental");
        require(bytes(uri).length > 0, "URI cannot be empty");
        _setTokenURI(tokenId, uri);
    }

    /**
     * @notice Owner permanently removes gear from the marketplace by burning its NFT.
     */
    function burnGear(uint256 tokenId) external onlyGearOwner(tokenId) nonReentrant {
        require(_rentals[tokenId].status == RentalStatus.None, "Gear is in an active rental");
        delete _gear[tokenId];
        _burn(tokenId);
        emit GearBurned(tokenId, msg.sender);
    }

    /**
     * @notice Owner inspects returned gear. claimAmount = 0 releases the deposit
     *         (minus any automatic late fee); > 0 files a damage claim the renter must answer.
     */
    function confirmReturn(uint256 tokenId, uint256 claimAmount) external onlyGearOwner(tokenId) nonReentrant {
        Rental storage r = _rentals[tokenId];
        require(r.status == RentalStatus.Returned, "Gear has not been returned");
        require(block.timestamp <= uint256(r.returnedAt) + INSPECTION_PERIOD, "Inspection period over");
        require(r.lateFee + claimAmount <= r.deposit, "Claim exceeds deposit");

        if (claimAmount == 0) {
            _settle(tokenId, r.lateFee);
            return;
        }
        r.claimAmount = claimAmount;
        r.claimedAt = uint64(block.timestamp);
        r.status = RentalStatus.Claimed;
        emit DamageClaimed(tokenId, msg.sender, claimAmount);
    }

    /**
     * @notice Owner takes the full deposit when the renter never returned the gear.
     */
    function claimDefault(uint256 tokenId) external onlyGearOwner(tokenId) nonReentrant {
        Rental storage r = _rentals[tokenId];
        require(r.status == RentalStatus.Active, "No active rental");
        require(block.timestamp > uint256(r.endsAt) + GRACE_PERIOD, "Grace period not over");

        address renter = r.renter;
        uint256 fee = (r.rentPaid * r.feeBps) / 10_000;
        uint256 toOwner = r.rentPaid - fee + r.deposit;

        _reputation[renter].defaults += 1;
        _gear[tokenId].listed = false;
        _clearUser(tokenId);
        _payout(msg.sender, toOwner, renter, 0, fee, r.rentPaid + r.deposit);
        openRentalsOf[renter] -= 1;
        delete _rentals[tokenId];

        emit RentalDefaulted(tokenId, msg.sender, renter, toOwner);
    }

    // ------------------------------------------------------------------
    // Renters
    // ------------------------------------------------------------------

    function rent(uint256 tokenId, uint256 numDays) external payable whenNotPaused notAdmin nonReentrant {
        address gearOwner = ownerOf(tokenId);
        Gear storage g = _gear[tokenId];
        require(g.listed, "Gear is not listed");
        require(!g.blocked, "Gear is blocked by moderation");
        require(_rentals[tokenId].status == RentalStatus.None, "Gear is already rented");
        require(msg.sender != gearOwner, "Owner cannot rent own gear");
        require(numDays >= 1 && numDays <= g.maxDays, "Invalid rental duration");

        uint256 rentDue = g.dailyRate * numDays;
        require(msg.value == rentDue + g.deposit, "Incorrect payment");

        uint64 nowTs = uint64(block.timestamp);
        uint64 endsAt = uint64(block.timestamp + numDays * 1 days);

        _rentals[tokenId] = Rental({
            renter: msg.sender,
            startedAt: nowTs,
            endsAt: endsAt,
            returnedAt: 0,
            claimedAt: 0,
            feeBps: uint16(platformFeeBps),
            rentPaid: rentDue,
            deposit: g.deposit,
            lateFee: 0,
            claimAmount: 0,
            status: RentalStatus.Active
        });
        g.timesRented += 1;
        totalEscrowed += msg.value;
        openRentalsOf[msg.sender] += 1;

        _users[tokenId] = UserInfo({user: msg.sender, expires: endsAt});
        emit UpdateUser(tokenId, msg.sender, endsAt);
        emit GearRented(tokenId, msg.sender, gearOwner, numDays, endsAt, rentDue, g.deposit);
    }

    /**
     * @notice Renter declares the gear handed back. Usage rights end immediately and a late
     *         fee of one daily rate per started late day is reserved from the deposit.
     */
    function returnGear(uint256 tokenId) external {
        Rental storage r = _rentals[tokenId];
        require(r.status == RentalStatus.Active, "No active rental");
        require(msg.sender == r.renter, "Only the renter can return");

        r.returnedAt = uint64(block.timestamp);
        r.lateFee = _lateFee(tokenId, r);
        r.status = RentalStatus.Returned;
        _clearUser(tokenId);

        emit GearReturned(tokenId, msg.sender, r.returnedAt, r.lateFee);
    }

    function acceptClaim(uint256 tokenId) external nonReentrant {
        Rental storage r = _rentals[tokenId];
        require(r.status == RentalStatus.Claimed, "No pending claim");
        require(msg.sender == r.renter, "Only the renter can respond");

        _reputation[r.renter].damageClaims += 1;
        _settle(tokenId, r.lateFee + r.claimAmount);
    }

    function disputeClaim(uint256 tokenId) external {
        Rental storage r = _rentals[tokenId];
        require(r.status == RentalStatus.Claimed, "No pending claim");
        require(msg.sender == r.renter, "Only the renter can respond");
        require(block.timestamp <= uint256(r.claimedAt) + INSPECTION_PERIOD, "Response window closed");

        r.status = RentalStatus.Disputed;
        emit ClaimDisputed(tokenId, msg.sender);
    }

    /**
     * @notice Anyone may settle a rental whose counterparty let a deadline lapse:
     *         - Returned and owner did not inspect in time -> deposit released (minus late fee)
     *         - Claimed and renter did not respond in time   -> claim is enforced
     */
    function finalizeExpired(uint256 tokenId) external nonReentrant {
        Rental storage r = _rentals[tokenId];
        if (r.status == RentalStatus.Returned) {
            require(block.timestamp > uint256(r.returnedAt) + INSPECTION_PERIOD, "Inspection period not over");
            _settle(tokenId, r.lateFee);
        } else if (r.status == RentalStatus.Claimed) {
            require(block.timestamp > uint256(r.claimedAt) + INSPECTION_PERIOD, "Response window not over");
            _reputation[r.renter].damageClaims += 1;
            _settle(tokenId, r.lateFee + r.claimAmount);
        } else {
            revert("Nothing to finalize");
        }
    }

    // ------------------------------------------------------------------
    // Everyone
    // ------------------------------------------------------------------

    function withdraw() external nonReentrant {
        uint256 amount = pendingWithdrawals[msg.sender];
        require(amount > 0, "Nothing to withdraw");
        pendingWithdrawals[msg.sender] = 0;
        totalPending -= amount;

        (bool ok, ) = payable(msg.sender).call{value: amount}("");
        require(ok, "ETH transfer failed");
        emit Withdrawn(msg.sender, amount);
    }

    // ------------------------------------------------------------------
    // Platform admin
    // ------------------------------------------------------------------

    function resolveDispute(uint256 tokenId, uint256 awardToOwner) external onlyOwner nonReentrant {
        Rental storage r = _rentals[tokenId];
        require(r.status == RentalStatus.Disputed, "No open dispute");
        require(awardToOwner <= r.claimAmount, "Award exceeds claim");

        if (awardToOwner > 0) {
            _reputation[r.renter].damageClaims += 1;
        }
        emit DisputeResolved(tokenId, awardToOwner);
        _settle(tokenId, r.lateFee + awardToOwner);
    }

    function setGearBlocked(uint256 tokenId, bool blocked) external onlyOwner {
        _requireOwned(tokenId);
        _gear[tokenId].blocked = blocked;
        emit GearBlocked(tokenId, blocked);
    }

    function setPlatformFee(uint256 newBps) external onlyOwner {
        require(newBps <= MAX_FEE_BPS, "Fee above 10%");
        emit PlatformFeeUpdated(platformFeeBps, newBps);
        platformFeeBps = newBps;
    }

    function withdrawFees(address payable to) external onlyOwner nonReentrant {
        require(to != address(0), "Invalid recipient");
        uint256 amount = accruedFees;
        require(amount > 0, "No fees to withdraw");
        accruedFees = 0;

        (bool ok, ) = to.call{value: amount}("");
        require(ok, "ETH transfer failed");
        emit FeesWithdrawn(to, amount);
    }

    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }

    function renounceOwnership() public view override onlyOwner {
        revert("Renouncing would strand open disputes");
    }

    /**
     * @notice Hand the admin role to a neutral account that owns no gear and has no open rentals.
     */
    function transferOwnership(address newOwner) public override onlyOwner {
        require(balanceOf(newOwner) == 0 && openRentalsOf[newOwner] == 0, "New admin must not be a marketplace user");
        super.transferOwnership(newOwner);
    }

    // ------------------------------------------------------------------
    // ERC-4907
    // ------------------------------------------------------------------

    /**
     * @dev Users are assigned only through rent() so usage rights always match a paid,
     *      escrowed rental.
     */
    function setUser(uint256, address, uint64) external pure override {
        revert("Users are assigned through rent()");
    }

    function userOf(uint256 tokenId) public view override returns (address) {
        UserInfo memory info = _users[tokenId];
        if (uint256(info.expires) >= block.timestamp) {
            return info.user;
        }
        return address(0);
    }

    function userExpires(uint256 tokenId) public view override returns (uint256) {
        return _users[tokenId].expires;
    }

    function supportsInterface(bytes4 interfaceId) public view override(ERC721URIStorage) returns (bool) {
        return interfaceId == type(IERC4907).interfaceId || super.supportsInterface(interfaceId);
    }

    // ------------------------------------------------------------------
    // Views
    // ------------------------------------------------------------------

    function totalMinted() external view returns (uint256) {
        return _nextTokenId - 1;
    }

    function getGear(uint256 tokenId) public view returns (GearView memory) {
        address gearOwner = _requireOwned(tokenId);
        return
            GearView({
                tokenId: tokenId,
                owner: gearOwner,
                tokenURI: tokenURI(tokenId),
                gear: _gear[tokenId],
                rental: _rentals[tokenId],
                currentUser: userOf(tokenId),
                userExpires: _users[tokenId].expires
            });
    }

    /**
     * @notice Every gear NFT that still exists (burned items are skipped).
     */
    function getAllGear() external view returns (GearView[] memory items) {
        uint256 minted = _nextTokenId - 1;
        uint256 live;
        for (uint256 id = 1; id <= minted; id++) {
            if (_ownerOf(id) != address(0)) live++;
        }
        items = new GearView[](live);
        uint256 i;
        for (uint256 id = 1; id <= minted; id++) {
            if (_ownerOf(id) != address(0)) {
                items[i++] = getGear(id);
            }
        }
    }

    function getReputation(address account) external view returns (Reputation memory) {
        return _reputation[account];
    }

    function quoteRent(uint256 tokenId, uint256 numDays)
        external
        view
        returns (uint256 rentDue, uint256 deposit, uint256 total)
    {
        _requireOwned(tokenId);
        Gear storage g = _gear[tokenId];
        rentDue = g.dailyRate * numDays;
        deposit = g.deposit;
        total = rentDue + deposit;
    }

    /**
     * @notice Late fee the renter would be charged if they returned the gear right now.
     */
    function currentLateFee(uint256 tokenId) external view returns (uint256) {
        Rental storage r = _rentals[tokenId];
        if (r.status != RentalStatus.Active) return r.lateFee;
        return _lateFee(tokenId, r);
    }

    // ------------------------------------------------------------------
    // Internals
    // ------------------------------------------------------------------

    /**
     * @dev Gear cannot change hands while any rental stage is open, so the escrow
     *      always pays out to the owner that the renter actually dealt with.
     */
    function _update(address to, uint256 tokenId, address auth) internal override returns (address) {
        address from = _ownerOf(tokenId);
        require(to != owner(), "Admin cannot own gear");
        if (from != address(0)) {
            require(_rentals[tokenId].status == RentalStatus.None, "Gear is in an active rental");
            if (_users[tokenId].user != address(0)) {
                _clearUser(tokenId);
            }
        }
        return super._update(to, tokenId, auth);
    }

    function _validateTerms(uint256 dailyRate, uint16 maxDays) private pure {
        require(dailyRate > 0, "Daily rate must be positive");
        require(maxDays >= 1 && maxDays <= MAX_RENTAL_DAYS, "Max days must be 1-90");
    }

    function _lateFee(uint256 tokenId, Rental storage r) private view returns (uint256) {
        if (block.timestamp <= r.endsAt) return 0;
        uint256 lateDays = (block.timestamp - r.endsAt + 1 days - 1) / 1 days;
        uint256 fee = lateDays * _gear[tokenId].dailyRate;
        return fee > r.deposit ? r.deposit : fee;
    }

    function _clearUser(uint256 tokenId) private {
        delete _users[tokenId];
        emit UpdateUser(tokenId, address(0), 0);
    }

    /**
     * @dev Close a rental: `deduction` comes out of the deposit and goes to the owner.
     */
    function _settle(uint256 tokenId, uint256 deduction) private {
        Rental storage r = _rentals[tokenId];
        address gearOwner = ownerOf(tokenId);
        address renter = r.renter;

        uint256 fee = (r.rentPaid * r.feeBps) / 10_000;
        uint256 toOwner = r.rentPaid - fee + deduction;
        uint256 toRenter = r.deposit - deduction;

        Reputation storage rep = _reputation[renter];
        rep.completed += 1;
        if (r.lateFee > 0) rep.late += 1;

        _payout(gearOwner, toOwner, renter, toRenter, fee, r.rentPaid + r.deposit);
        openRentalsOf[renter] -= 1;
        delete _rentals[tokenId];

        emit RentalSettled(tokenId, gearOwner, renter, toOwner, toRenter, fee);
    }

    function _payout(
        address gearOwner,
        uint256 toOwner,
        address renter,
        uint256 toRenter,
        uint256 fee,
        uint256 released
    ) private {
        totalEscrowed -= released;
        accruedFees += fee;
        pendingWithdrawals[gearOwner] += toOwner;
        pendingWithdrawals[renter] += toRenter;
        totalPending += toOwner + toRenter;
    }
}
