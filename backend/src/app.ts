import express, { ErrorRequestHandler } from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import swaggerUi from 'swagger-ui-express';
import swaggerDocument from './swagger.json';

import authRoutes from './routes/auth.routes';
import userRoutes from './routes/user.routes';
import denunciaRoutes from './routes/denuncia.routes';
import notificacaoRoutes from './routes/notificacao.routes';
import climaRoutes from './routes/clima.routes';
import { CABECALHO_SESSAO_INVALIDA } from './middlewares/session';

const app = express();

// Número de proxies à frente da API, para que req.ip seja o do cliente (Render: 1).
app.set('trust proxy', Number(process.env.TRUST_PROXY ?? 1));
app.disable('x-powered-by');

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

const allowedOrigins = [
  'http://localhost:3000',
  'http://localhost:3001',
  'http://localhost:8081',
  'http://localhost:8082',
];



if (process.env.FRONTEND_URL) {
  process.env.FRONTEND_URL.split(',').forEach((url) => {
    allowedOrigins.push(url.trim());

    allowedOrigins.push(url.trim().replace(/\/$/, ''));
  });
}

class OrigemNaoPermitidaError extends Error {}

const corsOptions: cors.CorsOptions = {
  origin: (origin, callback) => {

    if (!origin) return callback(null, true);
    if (allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new OrigemNaoPermitidaError(`CORS: origin '${origin}' not allowed`));
  },
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept', 'Origin'],
  exposedHeaders: [CABECALHO_SESSAO_INVALIDA],
  credentials: true,
  optionsSuccessStatus: 200,
};


app.options('*', cors(corsOptions));
app.use(cors(corsOptions));

// Corpo pequeno em todas as rotas; o registro de denúncia lê o próprio corpo (ver denuncia.routes).
const corpoPequeno = express.json({ limit: '100kb' });
app.use((req, res, next) => {
  if (req.method === 'POST' && /^\/denuncias\/?$/i.test(req.path)) return next();
  corpoPequeno(req, res, next);
});
app.use(cookieParser());

if (process.env.NODE_ENV !== 'production' || process.env.ENABLE_SWAGGER === 'true') {
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument));
}

app.get('/health', (req, res) => {
  res.status(200).send('OK');
});

app.use('/auth', authRoutes);
app.use('/users', userRoutes);
app.use('/denuncias', denunciaRoutes);
app.use('/notificacoes', notificacaoRoutes);
app.use('/clima', climaRoutes);

const tratarErro: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof OrigemNaoPermitidaError) {
    return res.status(403).json({ success: false, error: error.message });
  }
  if (error?.type === 'entity.too.large') {
    return res.status(413).json({ success: false, error: 'Requisição grande demais.' });
  }
  if (error?.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, error: 'JSON inválido.' });
  }
  console.error('[App] Erro inesperado:', error);
  res.status(500).json({ success: false, error: 'Internal server error' });
};
app.use(tratarErro);

export default app;
