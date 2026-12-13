// Explicit whitelists for what the API returns — never send passwordHash etc.

const num = (d) => (d === null || d === undefined ? null : Number(d));

export const serializeUser = (u) =>
  u && {
    id: u.id,
    fullName: u.fullName,
    email: u.email,
    phoneNumber: u.phoneNumber,
    profileImage: u.profileImage,
    role: u.role,
    verificationStatus: u.verificationStatus,
    rejectionReason: u.verificationStatus === 'REJECTED' ? u.rejectionReason : null,
    department: u.department ? { id: u.department.id, name: u.department.name } : null,
    academicYear: u.academicYear,
    mustChangePassword: u.mustChangePassword,
    // Module 7 — the student sees their own suspension reason on the "account suspended" screen.
    accountStatus: u.accountStatus,
    suspensionReason: u.accountStatus === 'ACTIVE' ? null : u.suspensionReason,
    suspendedAt: u.accountStatus === 'ACTIVE' ? null : u.suspendedAt,
    verifiedAt: u.verifiedAt,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
  };

export const serializeSeller = (u) =>
  u && {
    id: u.id,
    fullName: u.fullName,
    profileImage: u.profileImage,
    department: u.department ? u.department.name : null,
    academicYear: u.academicYear,
  };

export const serializeImage = (img) => ({
  id: img.id,
  imageUrl: img.imageUrl,
  isPrimary: img.isPrimary,
  position: img.position,
});

export const serializeProduct = (p) => {
  const images = (p.images || []).slice().sort((a, b) => a.position - b.position).map(serializeImage);
  return {
    id: p.id,
    title: p.title,
    description: p.description,
    category: p.category ? { id: p.category.id, name: p.category.name, slug: p.category.slug } : null,
    condition: p.condition,
    listingType: p.listingType,
    status: p.status,
    originalPrice: num(p.originalPrice),
    sellingPrice: num(p.sellingPrice),
    expectedValue: num(p.expectedValue),
    currency: p.currency,
    productAgeMonths: p.productAgeMonths,
    pickupDetails: p.pickupDetails,
    images,
    primaryImage: images.find((i) => i.isPrimary)?.imageUrl || images[0]?.imageUrl || null,
    seller: p.seller ? serializeSeller(p.seller) : undefined,
    sellerId: p.sellerId,
    soldAt: p.soldAt,
    archivedAt: p.archivedAt,
    // Module 7: removed by an administrator (the seller cannot restore it themselves).
    removedByAdmin: Boolean(p.removedByAdminAt),
    moderationReason: p.removedByAdminAt ? p.moderationReason : null,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
};

// ─── Module 4 ──────────────────────────────────────────────────────────────

/** Compact product shape used inside requests and transaction history. */
export const serializeProductSummary = (p) => {
  if (!p) return null;
  const images = (p.images || []).slice().sort((a, b) => a.position - b.position);
  return {
    id: p.id,
    title: p.title,
    status: p.status,
    listingType: p.listingType,
    condition: p.condition,
    category: p.category ? { id: p.category.id, name: p.category.name, slug: p.category.slug } : null,
    sellingPrice: num(p.sellingPrice),
    expectedValue: num(p.expectedValue),
    primaryImage: (images.find((i) => i.isPrimary) || images[0])?.imageUrl || null,
  };
};

/**
 * A request participant. Contact details (email/phone) are revealed to the other
 * participant only once the seller has ACCEPTED: they need them to arrange the
 * handover. Before that, only public profile fields are shared.
 */
const serializeParty = (u, revealContact) =>
  u && {
    id: u.id,
    fullName: u.fullName,
    profileImage: u.profileImage,
    department: u.department ? u.department.name : null,
    academicYear: u.academicYear,
    ...(revealContact ? { email: u.email, phoneNumber: u.phoneNumber } : {}),
  };

/** Which actions the viewer may take now (mirrors the checks in request.service.js). */
export const allowedRequestActions = (r, viewerId) => {
  const isSeller = r.sellerId === viewerId;
  const isRequester = r.requesterId === viewerId;
  const confirmed = (r.confirmations || []).some((c) => c.userId === viewerId);
  const a = [];
  if (r.status === 'PENDING') {
    if (isSeller) a.push('ACCEPT', 'REJECT');
    if (isRequester) a.push('CANCEL');
  }
  if (r.status === 'ACCEPTED') {
    if (!confirmed) a.push('CONFIRM_HANDOVER');
    // No cancelling once anyone has confirmed the handover (see cancelRequest).
    if ((isRequester || isSeller) && !(r.confirmations || []).length) a.push('CANCEL');
  }
  return a;
};

export const serializeRequest = (r, viewerId) => {
  const reveal = ['ACCEPTED', 'COMPLETED'].includes(r.status);
  const confirmedAt = (uid) => (r.confirmations || []).find((c) => c.userId === uid)?.confirmedAt || null;
  const cancelledBy =
    r.status !== 'CANCELLED' ? null : !r.cancelledById ? 'SYSTEM' : r.cancelledById === r.requesterId ? 'REQUESTER' : 'SELLER';
  return {
    id: r.id,
    requestType: r.requestType,
    status: r.status,
    viewerRole: r.sellerId === viewerId ? 'SELLER' : 'REQUESTER',
    message: r.message,
    responseMessage: r.responseMessage,
    cancelReason: r.cancelReason,
    cancelledBy,
    productTitle: r.productTitle,
    agreedPrice: num(r.agreedPrice),
    product: serializeProductSummary(r.product),
    offeredProduct: r.exchangeOffer
      ? { ...serializeProductSummary(r.exchangeOffer.offeredProduct), titleAtRequest: r.exchangeOffer.offeredProductTitle }
      : null,
    requester: serializeParty(r.requester, reveal),
    seller: serializeParty(r.seller, reveal),
    confirmations: { requester: confirmedAt(r.requesterId), seller: confirmedAt(r.sellerId) },
    allowedActions: allowedRequestActions(r, viewerId),
    acceptedAt: r.acceptedAt,
    rejectedAt: r.rejectedAt,
    cancelledAt: r.cancelledAt,
    completedAt: r.completedAt,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    ...(r.history
      ? {
          history: r.history.map((h) => ({
            id: h.id,
            previousStatus: h.previousStatus,
            newStatus: h.newStatus,
            changedBy: h.changedBy ? { id: h.changedBy.id, fullName: h.changedBy.fullName } : null,
            note: h.note,
            createdAt: h.createdAt,
          })),
        }
      : {}),
  };
};

/** Transaction-history row from the viewer's perspective. */
export const serializeTransaction = (r, viewerId) => {
  const asSeller = r.sellerId === viewerId;
  const other = asSeller ? r.requester : r.seller;
  const ROLE = {
    PURCHASE: asSeller ? 'SELLER' : 'BUYER',
    EXCHANGE: asSeller ? 'OWNER' : 'REQUESTER',
    DONATION: asSeller ? 'DONOR' : 'RECIPIENT',
  };
  return {
    id: r.id,
    requestType: r.requestType,
    status: r.status,
    role: ROLE[r.requestType],
    productTitle: r.productTitle,
    product: serializeProductSummary(r.product),
    offeredProduct: r.exchangeOffer ? { ...serializeProductSummary(r.exchangeOffer.offeredProduct), titleAtRequest: r.exchangeOffer.offeredProductTitle } : null,
    agreedPrice: num(r.agreedPrice),
    otherParty: other && { id: other.id, fullName: other.fullName, profileImage: other.profileImage, department: other.department?.name || null },
    createdAt: r.createdAt,
    completedAt: r.completedAt,
  };
};
