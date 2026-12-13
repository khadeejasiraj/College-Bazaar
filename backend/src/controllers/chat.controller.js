import { sendSuccess, paginationMeta } from '../utils/response.js';
import * as chat from '../services/chat.service.js';

export const start = async (req, res) => {
  const { conversation, created } = await chat.startConversation(req.user, req.body);
  return sendSuccess(res, {
    status: created ? 201 : 200,
    message: created ? 'Conversation started.' : 'Conversation opened.',
    data: { conversation, created },
  });
};

export const list = async (req, res) => {
  const { page, limit, search } = req.validatedQuery;
  const { items, total } = await chat.listConversations(req.user, { search, page, limit, skip: (page - 1) * limit });
  return sendSuccess(res, { data: { conversations: items }, meta: paginationMeta({ page, limit }, total) });
};

export const unread = async (req, res) => sendSuccess(res, { data: await chat.unreadSummary(req.user) });

export const getOne = async (req, res) =>
  sendSuccess(res, { data: { conversation: await chat.getConversation(req.user, req.params.id) } });

export const messages = async (req, res) =>
  sendSuccess(res, { data: await chat.listMessages(req.user, req.params.id, req.validatedQuery) });

export const send = async (req, res) => {
  const { message, duplicate } = await chat.sendMessage(req.user, req.params.id, req.body);
  return sendSuccess(res, { status: duplicate ? 200 : 201, data: { message, duplicate } });
};

export const markRead = async (req, res) => sendSuccess(res, { data: await chat.markRead(req.user, req.params.id) });

export const mute = async (req, res) =>
  sendSuccess(res, {
    message: req.body.muted ? 'Conversation muted.' : 'Conversation unmuted.',
    data: await chat.setMuted(req.user, req.params.id, req.body.muted),
  });

export const hide = async (req, res) =>
  sendSuccess(res, { message: 'Conversation removed from your list.', data: await chat.hideConversation(req.user, req.params.id) });
