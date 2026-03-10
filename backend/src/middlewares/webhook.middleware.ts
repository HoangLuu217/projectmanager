import {Request,Response,NextFunction} from 'express';
export const validateGitlabWebhook = (
    req: Request, 
    res: Response, 
    next: NextFunction
): Response | void => {
    //lấy token từ header để so sánh với token lưu trong env
    const token = req.headers['x-gitlab-token'] as string;
    // lấy token từ .env
    const secret = process.env.GITLAB_WEBHOOK_SECRET;
    
    // so sánh token 
    if (!token) {
        return res.status(400).json({ message: 'Missing X-Gitlab-Token header' });
    }
    if (token !== secret) {
        return res.status(401).json({ message: 'Invalid X-Gitlab-Token' });
    }
    console.log('✅ GitLab webhook validated successfully');
    return next();
};