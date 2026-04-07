import jwt from 'jsonwebtoken';

export interface JitsiTokenPayload {
  aud: string;
  iss: string;
  sub: string;
  room: string;
  exp: number;
  user?: {
    name: string;
    email: string;
    id: string;
    avatar?: string;
  };
  moderator?: boolean;
}

export function generateJitsiToken(
  roomName: string,
  userId: number,
  userName: string,
  userEmail: string,
  isModerator: boolean = false,
  avatar?: string
): string {
  const secret = process.env.JITSI_APP_SECRET || 'your-jitsi-secret-key';
  const appId = process.env.JITSI_APP_ID || 'vpaas-magic-cookie-xxxx';

  const now = Math.floor(Date.now() / 1000);
  const exp = now + 24 * 60 * 60; // Token expires in 24 hours

  const payload: JitsiTokenPayload = {
    aud: 'jitsi',
    iss: appId,
    sub: 'jitsi',
    room: roomName,
    exp,
    user: {
      name: userName,
      email: userEmail,
      id: userId.toString(),
      avatar,
    },
    moderator: isModerator,
  };

  return jwt.sign(payload, secret, { algorithm: 'HS256' });
}

export function verifyJitsiToken(token: string): JitsiTokenPayload | null {
  try {
    const secret = process.env.JITSI_APP_SECRET || 'your-jitsi-secret-key';
    const decoded = jwt.verify(token, secret, { algorithms: ['HS256'] });
    return decoded as JitsiTokenPayload;
  } catch (error) {
    console.error('Token verification failed:', error);
    return null;
  }
}

export function generateJitsiMeetingUrl(
  roomName: string,
  userId: number,
  userName: string,
  userEmail: string,
  isModerator: boolean = false,
  avatar?: string
): string {
  const jitsiServerUrl = process.env.JITSI_SERVER_URL || 'https://meet.jit.si';
  const token = generateJitsiToken(roomName, userId, userName, userEmail, isModerator, avatar);

  const params = new URLSearchParams({
    jwt: token,
  });

  return `${jitsiServerUrl}/${roomName}?${params.toString()}`;
}
