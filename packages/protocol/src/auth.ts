import { z } from "zod";

export const RegisterRequestSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, "用户名至少 3 个字符")
    .max(24, "用户名最多 24 个字符")
    .regex(/^[a-zA-Z0-9_]+$/, "用户名仅支持字母、数字和下划线"),
  password: z
    .string()
    .min(6, "密码至少 6 个字符")
    .max(128, "密码最多 128 个字符"),
  nickname: z
    .string()
    .trim()
    .min(1, "昵称不能为空")
    .max(24, "昵称最多 24 个字符"),
});
export type RegisterRequest = z.infer<typeof RegisterRequestSchema>;

export const LoginRequestSchema = z.object({
  username: z.string().trim().min(1, "请输入用户名"),
  password: z.string().min(1, "请输入密码"),
});
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const UserProfileSchema = z.object({
  id: z.string(),
  username: z.string(),
  nickname: z.string(),
  createdAt: z.number(),
});
export type UserProfile = z.infer<typeof UserProfileSchema>;

export const AuthResponseSchema = z.object({
  token: z.string(),
  user: UserProfileSchema,
});
export type AuthResponse = z.infer<typeof AuthResponseSchema>;
