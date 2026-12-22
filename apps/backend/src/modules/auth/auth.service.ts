import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt, { Secret, SignOptions } from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';
import { User, IUser } from '../user/user.model';
import { ensureDemoAccountData } from './demo-seed.service';

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  user: Partial<IUser>;
}

export class AuthService {
  private static get JWT_ACCESS_SECRET(): Secret {
    const secret = process.env.JWT_SECRET;
    if (!secret) throw new Error('Lỗi cấu hình server: JWT_SECRET chưa được thiết lập.');
    return secret;
  }
  private static get JWT_REFRESH_SECRET(): Secret {
    const secret = process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET;
    if (!secret) throw new Error('Lỗi cấu hình server: JWT_REFRESH_SECRET chưa được thiết lập.');
    return secret;
  }
  private static get googleClient(): OAuth2Client {
    return new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
  }

  // 1. Đăng ký Tài khoản mới (Tên hiển thị: name, Email, Mật khẩu)
  public static async register(data: {
    email: string;
    name: string;
    password: string;
  }): Promise<AuthTokens> {
    const email = data.email.trim().toLowerCase();
    const name = data.name.trim();

    if (data.password.length < 6) {
      throw { statusCode: 400, message: 'Mật khẩu phải có ít nhất 6 ký tự' };
    }

    const existingUser = await User.findOne({ email });

    if (existingUser) {
      throw { statusCode: 400, message: 'Email này đã được đăng ký tài khoản' };
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(data.password, salt);

    const user = await User.create({
      email,
      name,
      username: name,
      passwordHash,
    });

    const { accessToken, refreshToken } = this.generateTokens(user._id.toString(), user.role);

    return {
      user: {
        id: user._id,
        email: user.email,
        username: user.name || user.username,
        avatarUrl: user.avatarUrl,
        eloRating: user.eloRating,
        role: user.role,
      },
      accessToken,
      refreshToken,
    };
  }

  // 2. Đăng nhập chuẩn bằng Email & Mật khẩu
  public static async login(data: {
    email: string;
    password: string;
  }): Promise<AuthTokens> {
    const email = data.email.trim().toLowerCase();
    const user = await User.findOne({ email });

    if (!user) {
      throw { statusCode: 401, message: 'Email hoặc mật khẩu không chính xác' };
    }

    const isPasswordValid = await bcrypt.compare(data.password, user.passwordHash);
    if (!isPasswordValid) {
      throw { statusCode: 401, message: 'Email hoặc mật khẩu không chính xác' };
    }

    const { accessToken, refreshToken } = this.generateTokens(user._id.toString(), user.role);

    return {
      user: {
        id: user._id,
        email: user.email,
        username: user.name || user.username,
        avatarUrl: user.avatarUrl,
        eloRating: user.eloRating,
        role: user.role,
      },
      accessToken,
      refreshToken,
    };
  }

  // 2b. Đăng nhập 1 chạm vào tài khoản Demo có sẵn lịch sử ván đấu & hồ sơ ML
  public static async demoLogin(): Promise<AuthTokens> {
    const user = await ensureDemoAccountData();
    const { accessToken, refreshToken } = this.generateTokens(user._id.toString(), user.role);

    return {
      user: {
        id: user._id,
        email: user.email,
        username: user.name || user.username,
        avatarUrl: user.avatarUrl,
        eloRating: user.eloRating,
        role: user.role,
      },
      accessToken,
      refreshToken,
    };
  }

  // 3. Đăng nhập bằng Google (Google OAuth 2.0)
  public static async googleLogin(idToken: string): Promise<AuthTokens> {
    try {
      const googleClientId = process.env.GOOGLE_CLIENT_ID;
      if (!googleClientId) {
        throw { statusCode: 500, message: 'Lỗi cấu hình server: GOOGLE_CLIENT_ID chưa được thiết lập.' };
      }

      let email = '';
      let name = '';
      let picture = '';

      if (idToken.startsWith('ya29.') || idToken.split('.').length !== 3) {
        // Xác minh audience/azp qua tokeninfo để tránh dùng access token cấp cho ứng dụng khác
        const tokenInfoRes = await fetch(
          `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(idToken)}`
        );
        if (!tokenInfoRes.ok) {
          throw { statusCode: 400, message: 'Xác thực Google Access Token thất bại' };
        }
        const tokenInfo: any = await tokenInfoRes.json();
        const tokenAudience = tokenInfo.aud || tokenInfo.azp;
        if (tokenAudience !== googleClientId) {
          throw { statusCode: 400, message: 'Google Access Token không thuộc ứng dụng này' };
        }

        const googleRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
          headers: { Authorization: `Bearer ${idToken}` },
        });

        if (!googleRes.ok) {
          throw { statusCode: 400, message: 'Xác thực Google Access Token thất bại' };
        }

        const payload: any = await googleRes.json();
        if (!payload?.email || payload.email_verified !== true) {
          throw { statusCode: 400, message: 'Email Google chưa được xác minh' };
        }
        email = String(payload.email).trim().toLowerCase();
        name = (payload.name || payload.given_name || email.split('@')[0]).trim();
        picture = payload.picture || '';
      } else {
        const ticket = await this.googleClient.verifyIdToken({
          idToken,
          audience: googleClientId,
        });
        const payload = ticket.getPayload();
        if (!payload || !payload.email || payload.email_verified !== true) {
          throw { statusCode: 400, message: 'Xác thực Token Google thất bại hoặc email chưa được xác minh' };
        }
        email = payload.email.trim().toLowerCase();
        name = (payload.name || payload.given_name || email.split('@')[0]).trim();
        picture = payload.picture || '';
      }

      if (!email) {
        throw { statusCode: 400, message: 'Không lấy được Email từ Google' };
      }

      let user = await User.findOne({ email });

      if (!user) {
        const randomPassword = crypto.randomBytes(24).toString('hex');
        const salt = await bcrypt.genSalt(10);
        const passwordHash = await bcrypt.hash(randomPassword, salt);

        user = await User.create({
          email,
          name,
          username: name,
          passwordHash,
          avatarUrl: picture || `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(name)}`,
        });
      } else if (picture && user.avatarUrl !== picture) {
        user.avatarUrl = picture;
        await user.save();
      }

      const { accessToken, refreshToken } = this.generateTokens(user._id.toString(), user.role);

      return {
        user: {
          id: user._id,
          email: user.email,
          username: user.name || user.username,
          avatarUrl: user.avatarUrl,
          eloRating: user.eloRating,
          role: user.role,
        },
        accessToken,
        refreshToken,
      };
    } catch (err: any) {
      console.error('❌ Google Login Error:', err);
      throw {
        statusCode: err?.statusCode || 400,
        message: err?.message || 'Xác thực Google OAuth thất bại',
      };
    }
  }

  // 4. Làm mới Token (Silent Refresh Token Mechanism)
  public static async refreshAccessToken(token: string): Promise<AuthTokens> {
    try {
      const decoded = jwt.verify(token, this.JWT_REFRESH_SECRET) as { userId: string; role: string };
      const user = await User.findById(decoded.userId);

      if (!user) {
        throw { statusCode: 401, message: 'Tài khoản không tồn tại hoặc đã bị vô hiệu hóa' };
      }

      const tokens = this.generateTokens(user._id.toString(), user.role);

      return {
        user: {
          id: user._id,
          email: user.email,
          username: user.name || user.username,
          avatarUrl: user.avatarUrl,
          eloRating: user.eloRating,
          role: user.role,
        },
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
      };
    } catch (err: any) {
      throw { statusCode: 401, message: 'RefreshToken không hợp lệ hoặc đã hết hạn' };
    }
  }

  // Access token lasts 2h (covers full games/tournaments cleanly); refresh token matches the 7d httpOnly cookie.
  private static generateTokens(userId: string, role: string): { accessToken: string; refreshToken: string } {
    const accessOptions: SignOptions = { expiresIn: '2h' };
    const refreshOptions: SignOptions = { expiresIn: '7d' };

    const accessToken = jwt.sign({ userId, role }, this.JWT_ACCESS_SECRET, accessOptions);
    const refreshToken = jwt.sign({ userId, role }, this.JWT_REFRESH_SECRET, refreshOptions);

    return { accessToken, refreshToken };
  }
}
