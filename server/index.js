import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
import transactionsRouter from './routes/transactions.js';
import statementsRouter from './routes/statements.js';
import dashboardRouter from './routes/dashboard.js';
import uploadRouter from './routes/upload.js';
import merchantsRouter from './routes/merchants.js';
import merchantPatternsRouter from './routes/merchant-patterns.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
// Serve uploaded statements (PDFs)
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// API Routes
app.use('/api/transactions', transactionsRouter);
app.use('/api/statements', statementsRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/upload', uploadRouter);
app.use('/api/merchants', merchantsRouter);
app.use('/api/merchant-patterns', merchantPatternsRouter);

// Health check
app.get('/api/health', (req, res) => {
	res.json({ status: 'ok' });
});

app.listen(PORT, () => {
	console.log(`Server running on http://localhost:${PORT}`);
});

