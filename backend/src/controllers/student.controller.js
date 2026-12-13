import { sendSuccess } from '../utils/response.js';
import { serializeUser } from '../utils/serializers.js';
import { updateProfile as updateProfileService } from '../services/student.service.js';

export const getProfile = async (req, res) => sendSuccess(res, { data: { user: serializeUser(req.user) } });

export const updateProfile = async (req, res) => {
  const user = await updateProfileService(req.user, req.body, req.file);
  return sendSuccess(res, { message: 'Profile updated.', data: { user: serializeUser(user) } });
};
