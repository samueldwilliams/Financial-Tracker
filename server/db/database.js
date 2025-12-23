import Database from 'better-sqlite3';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { existsSync, mkdirSync } from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Ensure data directory exists
const dataDir = join(__dirname, '../../data');
if (!existsSync(dataDir)) {
	mkdirSync(dataDir, { recursive: true });
}

const dbPath = join(dataDir, 'financial_tracker.db');
const db = new Database(dbPath);

// Enable foreign keys
db.pragma('foreign_keys = ON');

// Initialize schema
function initializeSchema() {
	// Transactions table
	db.exec(`
		CREATE TABLE IF NOT EXISTS transactions (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			date DATE NOT NULL,
			post_date DATE,
			amount REAL NOT NULL,
			description TEXT NOT NULL,
			category TEXT,
			subcategory TEXT,
			account_type TEXT NOT NULL,
			transaction_type TEXT,
			card_number TEXT,
			reference_number TEXT,
			frequency TEXT,
			statement_file_id INTEGER,
			month INTEGER NOT NULL,
			year INTEGER NOT NULL,
			created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (statement_file_id) REFERENCES statement_files(id)
		)
	`);

	// Account balances table
	db.exec(`
		CREATE TABLE IF NOT EXISTS account_balances (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			account_name TEXT NOT NULL,
			balance REAL NOT NULL,
			month INTEGER NOT NULL,
			year INTEGER NOT NULL,
			updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
			UNIQUE(account_name, month, year)
		)
	`);

	// Merchant mappings table
	db.exec(`
		CREATE TABLE IF NOT EXISTS merchant_mappings (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			merchant_pattern TEXT NOT NULL UNIQUE,
			category TEXT NOT NULL,
			subcategory TEXT,
			frequency TEXT,
			created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
		)
	`);

	// Merchants table
	db.exec(`
		CREATE TABLE IF NOT EXISTS merchants (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			canonical_name TEXT UNIQUE NOT NULL,
			category TEXT NOT NULL,
			subcategory TEXT,
			notes TEXT,
			created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
		)
	`);

	// Merchant patterns table - drop and recreate (one-time destructive migration)
	const tableExists = db.prepare(`
		SELECT name FROM sqlite_master 
		WHERE type='table' AND name='merchant_patterns'
	`).get();

	if (tableExists) {
		db.exec(`DROP TABLE merchant_patterns`);
	}

	db.exec(`
		CREATE TABLE merchant_patterns (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			merchant_id INTEGER NOT NULL,
			pattern TEXT NOT NULL,
			match_type TEXT DEFAULT 'contains',
			priority INTEGER DEFAULT 100,
			created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (merchant_id) REFERENCES merchants(id)
		)
	`);

	// Statement files table
	db.exec(`
		CREATE TABLE IF NOT EXISTS statement_files (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			filename TEXT NOT NULL,
			file_path TEXT NOT NULL,
			month INTEGER NOT NULL,
			year INTEGER NOT NULL,
			uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
		)
	`);

	// Create indexes for better query performance
	db.exec(`
		CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(year, month);
		CREATE INDEX IF NOT EXISTS idx_transactions_description ON transactions(description);
		CREATE INDEX IF NOT EXISTS idx_account_balances_date ON account_balances(year, month);
		CREATE INDEX IF NOT EXISTS idx_statement_files_date ON statement_files(year, month);
	`);

	// Backfill statement_file_id column if upgrading an existing DB
	const hasStatementFileId = db.prepare(`
		SELECT COUNT(*) as cnt 
		FROM pragma_table_info('transactions') 
		WHERE name = 'statement_file_id'
	`).get().cnt > 0;

	if (!hasStatementFileId) {
		db.exec(`ALTER TABLE transactions ADD COLUMN statement_file_id INTEGER;`);
		db.exec(`CREATE INDEX IF NOT EXISTS idx_transactions_file ON transactions(statement_file_id);`);
	}

	// Backfill merchant_id column if upgrading an existing DB
	const hasMerchantId = db.prepare(`
		SELECT COUNT(*) as cnt 
		FROM pragma_table_info('transactions') 
		WHERE name = 'merchant_id'
	`).get().cnt > 0;

	if (!hasMerchantId) {
		db.exec(`ALTER TABLE transactions ADD COLUMN merchant_id INTEGER;`);
		db.exec(`CREATE INDEX IF NOT EXISTS idx_transactions_merchant ON transactions(merchant_id);`);
	}
}

// Initialize on first load
initializeSchema();

export default db;

