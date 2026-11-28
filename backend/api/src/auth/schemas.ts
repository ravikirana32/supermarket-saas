import { z } from 'zod';
export const loginSchema = z.object({
  identifier: z.string().trim().min(3).max(320),
  password: z.string().min(1).max(128)
});
export const refreshSchema = z.object({ refreshToken: z.string().min(40).max(256) });
export const logoutSchema = z.object({ refreshToken: z.string().min(40).max(256) });
