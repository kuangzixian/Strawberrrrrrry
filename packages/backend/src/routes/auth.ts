import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { User } from '../models/User.js';
import { generateToken } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const router = Router();

const authSchema = z.object({
  nickname: z.string().min(1).max(20),
  password: z.string().min(4).max(50),
});

// POST /register
router.post('/register', validate(authSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { nickname, password } = req.body;

    const existing = await User.findOne({ nickname });
    if (existing) {
      res.status(400).json({ error: '昵称已被使用' });
      return;
    }

    const user = await User.create({ nickname, password });
    const token = generateToken(String(user._id), user.nickname);
    res.status(201).json({ token, nickname: user.nickname });
  } catch (err) {
    next(err);
  }
});

// POST /login
router.post('/login', validate(authSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { nickname, password } = req.body;

    const user = await User.findOne({ nickname });
    if (!user) {
      res.status(401).json({ error: '昵称或密码错误' });
      return;
    }

    const valid = await user.comparePassword(password);
    if (!valid) {
      res.status(401).json({ error: '昵称或密码错误' });
      return;
    }

    const token = generateToken(String(user._id), user.nickname);
    res.json({ token, nickname: user.nickname });
  } catch (err) {
    next(err);
  }
});

export default router;
