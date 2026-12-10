import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import { buildBackendPromptPdfBuffer } from './server/backendPromptPdf.ts';
import { buildComprehensiveManualPdfBuffer } from './server/comprehensiveManualPdf.ts';
import { buildFrontendPromptPdfBuffer } from './server/frontendPromptPdf.ts';
import { buildPresentationPdfBuffer, buildPresentationPptxBuffer } from './server/presentationDeck.ts';
import { buildProjectReportPdfBuffer } from './server/projectReportPdf.ts';
import { buildPromptsPdfBuffer } from './server/promptPdf.ts';
import { fetchNewsArticleFromUrl } from './server/urlFetcher.ts';
import { buildProjectZipBuffer } from './server/zipExport.ts';
import type { StreamProgressEvent } from './src/types/analysis.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const rawEnvPort = Number(process.env.PORT);
const nginxPort = Number(process.env.NGINX_PORT);
const defaultAppPort = Number(process.env.DEFAULT_APP_PORT) || 3000;
const PORT =
  rawEnvPort && (!nginxPort || rawEnvPort !== nginxPort)
    ? rawEnvPort
    : defaultAppPort;
const distDir = path.join(__dirname, 'dist');
const hasDistBuild = fs.existsSync(path.join(distDir, 'index.html'));
const isProd =
  process.env.NODE_ENV === 'production' ||
  (process.env.NODE_ENV !== 'development' && hasDistBuild);

const firebaseConfigPath = path.join(__dirname, 'firebase-applet-config.json');
let firebaseConfig: { apiKey?: string; projectId?: string } = {};
try {
  if (fs.existsSync(firebaseConfigPath)) {
    firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf8')) as {
      apiKey?: string;
      projectId?: string;
    };
  }
} catch (err) {
  console.warn('Could not read firebase-applet-config.json:', err);
}

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const ALLOWED_VIDEO_MIMES = new Set(['video/mp4', 'video/webm', 'video/quicktime']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 20 * 1024 * 1024, // 20 MB max per media file
    files: 2,
  },
});

interface AuthenticatedRequest extends Request {
  idToken?: string;
  user?: {
    uid: string;
    email: string;
    name: string;
  };
}

// Simple per-user rate limit map (15 requests per 60s)
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(uid: string): boolean {
  const now = Date.now();
  const entry = rateBuckets.get(uid);
  if (!entry || now > entry.resetAt) {
    rateBuckets.set(uid, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 15) return false;
  entry.count += 1;
  return true;
}

function checkBearerPresent(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void {
  const authHeader = req.headers.authorization || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const idToken = match?.[1]?.trim();
  if (!idToken) {
    res.status(401).json({ error: 'Please sign in before running an analysis.' });
    return;
  }
  req.idToken = idToken;
  next();
}

function parseOptionalMultipart(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (!req.is('multipart/form-data')) {
    next();
    return;
  }
  upload.fields([
    { name: 'image', maxCount: 1 },
    { name: 'video', maxCount: 1 },
  ])(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        res.status(400).json({ error: 'Media file exceeds the 20 MB size limit.' });
        return;
      }
      res.status(400).json({ error: err.message });
      return;
    }
    if (err) {
      res.status(400).json({ error: 'Invalid upload payload.' });
      return;
    }
    next();
  });
}

async function verifyFirebaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const idToken = req.idToken;
  if (!idToken) {
    res.status(401).json({ error: 'Please sign in before running an analysis.' });
    return;
  }

  if (!firebaseConfig.apiKey) {
    res.status(503).json({ error: 'Firebase authentication is not configured on this server.' });
    return;
  }

  try {
    const verifyRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
        signal: AbortSignal.timeout(8000),
      },
    );
    if (!verifyRes.ok) {
      res.status(401).json({ error: 'Your sign-in session expired. Please sign in again.' });
      return;
    }
    const payload = (await verifyRes.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        emailVerified?: boolean;
        displayName?: string;
      }>;
    };
    const u = payload.users?.[0];
    if (!u?.localId || !u.email) {
      res.status(401).json({ error: 'Invalid authentication token.' });
      return;
    }
    if (!u.emailVerified) {
      res.status(403).json({ error: 'Please verify your email address to continue.' });
      return;
    }
    req.user = {
      uid: u.localId,
      email: u.email,
      name: u.displayName || u.email,
    };
    next();
  } catch (err) {
    console.error('Auth verification error:', err);
    res.status(503).json({ error: 'Could not verify authentication right now. Please try again.' });
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  app.get('/healthz', (_req, res) => {
    res.status(200).json({ ok: true });
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      factCheckConfigured: Boolean(process.env.GOOGLE_FACTCHECK_API_KEY),
      gnewsConfigured: Boolean(process.env.GNEWS_API_KEY),
    });
  });

  app.post(
    '/api/fetch-url',
    checkBearerPresent,
    verifyFirebaseAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      if (!req.user || !checkRateLimit(req.user.uid)) {
        res.status(429).json({ error: 'Rate limit reached. Please wait a minute before trying again.' });
        return;
      }

      const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
      if (!rawUrl || rawUrl.length > 2000) {
        res.status(400).json({ error: 'Please provide a valid article URL.' });
        return;
      }

      try {
        const article = await fetchNewsArticleFromUrl(rawUrl);
        res.json(article);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to fetch article from that URL.';
        res.status(400).json({ error: msg });
      }
    },
  );

  app.post(
    '/api/analyze',
    checkBearerPresent,
    parseOptionalMultipart,
    verifyFirebaseAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      if (!req.user || !checkRateLimit(req.user.uid)) {
        res.status(429).json({ error: 'Rate limit reached. Please wait a minute before analyzing again.' });
        return;
      }

      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to enable real-time Gemini analysis.',
        });
        return;
      }

      const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      const skipQuickVerdict =
        req.body?.skipQuickVerdict === true || req.body?.skipQuickVerdict === 'true';
      const analysisMode: 'quick' | 'full' =
        req.body?.analysisMode === 'quick' ? 'quick' : 'full';
      if (rawText.length > 4000) {
        res.status(400).json({ error: 'Text exceeds maximum length of 4,000 characters.' });
        return;
      }

      const files = req.files as Record<string, Express.Multer.File[]> | undefined;
      const imageFile = files?.image?.[0];
      const videoFile = files?.video?.[0];

      if (imageFile && !ALLOWED_IMAGE_MIMES.has(imageFile.mimetype)) {
        res.status(400).json({ error: 'Unsupported image format. Please upload PNG, JPEG, WEBP, or GIF.' });
        return;
      }
      if (imageFile && imageFile.size > 12 * 1024 * 1024) {
        res.status(400).json({ error: 'Image must be 12 MB or smaller.' });
        return;
      }
      if (videoFile && !ALLOWED_VIDEO_MIMES.has(videoFile.mimetype)) {
        res.status(400).json({ error: 'Unsupported video format. Please upload MP4, WEBM, or MOV.' });
        return;
      }

      if (rawText.length < 10 && !imageFile && !videoFile) {
        res.status(400).json({
          error: 'Please enter at least 10 characters of text or upload an image or video.',
        });
        return;
      }

      // HTTP/2-safe SSE headers (omit hop-by-hop Connection: keep-alive)
      res.status(200);
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders();
      res.write(': stream-open\n\n');

      let clientDisconnected = false;
      res.on('close', () => {
        clientDisconnected = true;
      });

      const heartbeat = setInterval(() => {
        if (!clientDisconnected && !res.writableEnded) {
          res.write(': ping\n\n');
        }
      }, 8000);

      const emit = (event: StreamProgressEvent) => {
        if (!clientDisconnected && !res.writableEnded) {
          res.write(`data: ${JSON.stringify(event)}\n\n`);
        }
      };

      try {
        const { analyzeMultimodalStream } = await import('./server/analyzer.ts');
        await analyzeMultimodalStream(
          {
            text: rawText || undefined,
            skipQuickVerdict,
            mode: analysisMode,
            image: imageFile
              ? {
                  buffer: imageFile.buffer,
                  mimeType: imageFile.mimetype,
                  fileName: imageFile.originalname || 'image',
                }
              : undefined,
            video: videoFile
              ? {
                  buffer: videoFile.buffer,
                  mimeType: videoFile.mimetype,
                  fileName: videoFile.originalname || 'video',
                }
              : undefined,
          },
          emit,
        );
      } catch (err) {
        let formatted = 'Analysis failed. Please try again.';
        try {
          const { formatGeminiError, isQuotaOrRateLimitError, isTransientServerError } = await import(
            './server/analyzer.ts'
          );
          formatted = formatGeminiError(err);
          if (isQuotaOrRateLimitError(err) || isTransientServerError(err)) {
            console.warn('Analysis temporary upstream notice:', formatted);
          } else {
            console.error('Analysis error:', err);
          }
        } catch {
          console.error('Analysis error:', err);
          if (err instanceof Error && err.message) formatted = err.message;
        }
        emit({ type: 'error', error: formatted });
      } finally {
        clearInterval(heartbeat);
        if (!res.writableEnded) {
          res.end();
        }
      }
    },
  );

  app.get('/aimfnaai.zip', (_req, res) => {
    try {
      const zipBuf = buildProjectZipBuffer(__dirname, 'aimfnaai');
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="aimfnaai.zip"');
      res.setHeader('Content-Length', String(zipBuf.length));
      res.send(zipBuf);
    } catch (err) {
      console.error('ZIP export failed:', err);
      res.status(500).json({ error: 'Failed to generate aimfnaai.zip.' });
    }
  });

  app.get('/AIMFNA_Project_Development_Report.pdf', (_req, res) => {
    const candidates = [
      '/tmp/aimfna-report/AIMFNA_Project_Development_Report.pdf',
      path.join(
        __dirname,
        '.aistudio/artifacts/brain/8e48dacf-d52e-44fe-a23b-342fe1f156c9/AIMFNA_Project_Development_Report.pdf',
      ),
    ];
    const pdfPath = candidates.find((p) => fs.existsSync(p));
    if (!pdfPath) {
      res.status(404).json({ error: 'Project development report PDF not found.' });
      return;
    }
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="AIMFNA_Project_Development_Report.pdf"');
    res.sendFile(pdfPath);
  });

  app.get('/AIMFNA_Project_Presentation.pptx', async (_req, res) => {
    try {
      const pptxBuf = await buildPresentationPptxBuffer(__dirname);
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      );
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="AIMFNA_Project_Presentation.pptx"',
      );
      res.setHeader('Content-Length', String(pptxBuf.length));
      res.send(pptxBuf);
    } catch (err) {
      console.error('PPTX presentation export failed:', err);
      res.status(500).json({ error: 'Failed to generate AIMFNA_Project_Presentation.pptx.' });
    }
  });

  app.get('/AIMFNA_Project_Presentation.pdf', (_req, res) => {
    try {
      const pdfBuf = buildPresentationPdfBuffer(__dirname);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="AIMFNA_Project_Presentation.pdf"',
      );
      res.setHeader('Content-Length', String(pdfBuf.length));
      res.send(pdfBuf);
    } catch (err) {
      console.error('PDF presentation export failed:', err);
      res.status(500).json({ error: 'Failed to generate AIMFNA_Project_Presentation.pdf.' });
    }
  });

  app.get('/AIMFNA_Frontend_Backend_Prompts.pdf', (_req, res) => {
    try {
      const pdfBuf = buildPromptsPdfBuffer();
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="AIMFNA_Frontend_Backend_Prompts.pdf"',
      );
      res.setHeader('Content-Length', String(pdfBuf.length));
      res.send(pdfBuf);
    } catch (err) {
      console.error('Prompts PDF export failed:', err);
      res.status(500).json({ error: 'Failed to generate AIMFNA_Frontend_Backend_Prompts.pdf.' });
    }
  });

  app.get('/AIMFNA_Frontend_Prompt.pdf', (_req, res) => {
    try {
      const pdfBuf = buildFrontendPromptPdfBuffer(__dirname);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="AIMFNA_Frontend_Prompt.pdf"',
      );
      res.setHeader('Content-Length', String(pdfBuf.length));
      res.send(pdfBuf);
    } catch (err) {
      console.error('Frontend prompt PDF export failed:', err);
      res.status(500).json({ error: 'Failed to generate AIMFNA_Frontend_Prompt.pdf.' });
    }
  });

  app.get('/AIMFNA_Backend_Prompt.pdf', (_req, res) => {
    try {
      const pdfBuf = buildBackendPromptPdfBuffer();
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="AIMFNA_Backend_Prompt.pdf"',
      );
      res.setHeader('Content-Length', String(pdfBuf.length));
      res.send(pdfBuf);
    } catch (err) {
      console.error('Backend prompt PDF export failed:', err);
      res.status(500).json({ error: 'Failed to generate AIMFNA_Backend_Prompt.pdf.' });
    }
  });

  app.get('/AIMFNA_Comprehensive_Project_Report.pdf', (_req, res) => {
    try {
      const pdfBuf = buildProjectReportPdfBuffer();
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="AIMFNA_Comprehensive_Project_Report.pdf"',
      );
      res.setHeader('Content-Length', String(pdfBuf.length));
      res.send(pdfBuf);
    } catch (err) {
      console.error('Project report PDF export failed:', err);
      res.status(500).json({ error: 'Failed to generate AIMFNA_Comprehensive_Project_Report.pdf.' });
    }
  });

  app.get('/AIMFNA_Complete_Project_Manual.pdf', (_req, res) => {
    try {
      const pdfBuf = buildComprehensiveManualPdfBuffer(__dirname);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="AIMFNA_Complete_Project_Manual.pdf"',
      );
      res.setHeader('Content-Length', String(pdfBuf.length));
      res.send(pdfBuf);
    } catch (err) {
      console.error('Complete manual PDF export failed:', err);
      res.status(500).json({ error: 'Failed to generate AIMFNA_Complete_Project_Manual.pdf.' });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (!fs.existsSync(indexPath)) {
        res.status(503).send('Application build not found.');
        return;
      }
      res.sendFile(indexPath);
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`AIMFNA server listening on http://0.0.0.0:${PORT} (${isProd ? 'production' : 'development'})`);
  });

  server.on('error', (err) => {
    console.error(`AIMFNA server failed to bind port ${PORT}:`, err);
    process.exit(1);
  });

  // Match Cloud Run / nginx upstream keep-alive timeouts to prevent 502 resets
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;

  process.on('SIGTERM', () => {
    server.close(() => process.exit(0));
  });
}

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled promise rejection:', reason);
});

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
