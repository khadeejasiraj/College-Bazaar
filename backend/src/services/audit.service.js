// Module 7 — administrator audit trail.
// logAdminAction() is called with the SAME transaction client (`tx`) as the
// action it records, so an action and its audit row are committed together or
// not at all. Audit rows are append-only: there is no update or delete API.
import { prisma } from '../config/prisma.js';

export const logAdminAction = (tx, { adminId, actionType, targetType, targetId, reason = null, metadata = null }) =>
  tx.adminAuditLog.create({
    data: { adminId, actionType, targetType, targetId: String(targetId), reason: reason || null, metadata: metadata ?? undefined },
  });

export const listAuditLogs = async ({ actionType, targetType, targetId, adminId, from, to, skip, limit }) => {
  const where = {
    ...(actionType ? { actionType } : {}),
    ...(targetType ? { targetType } : {}),
    ...(targetId ? { targetId } : {}),
    ...(adminId ? { adminId } : {}),
    ...(from || to ? { createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {}),
  };
  const [items, total] = await Promise.all([
    prisma.adminAuditLog.findMany({
      where,
      include: { admin: { select: { id: true, fullName: true, email: true } } },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.adminAuditLog.count({ where }),
  ]);
  return { items, total };
};

export const serializeAuditLog = (l) => ({
  id: l.id,
  actionType: l.actionType,
  targetType: l.targetType,
  targetId: l.targetId,
  reason: l.reason,
  metadata: l.metadata,
  admin: l.admin ? { id: l.admin.id, fullName: l.admin.fullName, email: l.admin.email } : null,
  createdAt: l.createdAt,
});
