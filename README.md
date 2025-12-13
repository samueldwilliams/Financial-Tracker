# Financial Tracker

A personal finance tracking web application built with SvelteKit, Express.js, and SQLite.

## Features

- **Transaction Management**: View and manage financial transactions by month
- **Bank Statement Processing**: Upload PDF statements for automatic transaction extraction (coming soon)
- **Account Balance Tracking**: Manually track account balances by month
- **Merchant Mapping**: Automatically categorize transactions based on merchant patterns
- **Excel Export**: Export monthly transactions to Excel files
- **Dashboard**: View financial summaries and charts (coming soon)

## Tech Stack

- **Frontend**: SvelteKit
- **Backend**: Express.js
- **Database**: SQLite (better-sqlite3)
- **PDF Processing**: pdf-parse
- **Excel Export**: xlsx

## Setup

1. Install dependencies:
```bash
npm install
```

2. Start the Express server (with auto-reload):
```bash
npm run dev:server
```

3. In a separate terminal, start the SvelteKit dev server:
```bash
npm run dev
```

4. Open your browser to `http://localhost:5173`

## Project Structure

```
FinancialTracker/
├── server/           # Express backend
│   ├── db/          # Database setup and queries
│   ├── routes/      # API routes
│   └── services/    # Business logic services
├── src/             # SvelteKit frontend
│   ├── routes/      # Page routes
│   └── lib/         # Components and utilities
└── data/            # SQLite database (created automatically)
└── uploads/         # Uploaded PDF files (created automatically)
```

## API Endpoints

### Transactions
- `GET /api/transactions/month/:year/:month` - Get transactions for a month
- `GET /api/transactions/all` - Get all transactions
- `POST /api/transactions` - Create a transaction
- `POST /api/transactions/bulk` - Create multiple transactions
- `PUT /api/transactions/:id` - Update a transaction
- `DELETE /api/transactions/:id` - Delete a transaction

### Merchant Mappings
- `GET /api/transactions/merchant-mappings` - Get all mappings
- `POST /api/transactions/merchant-mappings` - Create a mapping
- `PUT /api/transactions/merchant-mappings/:id` - Update a mapping
- `DELETE /api/transactions/merchant-mappings/:id` - Delete a mapping

### Statements
- `GET /api/statements/files` - Get all statement files
- `GET /api/statements/files/:year/:month` - Get files for a month
- `GET /api/statements/months` - Get unique months/years
- `GET /api/statements/export/:year/:month` - Export to Excel

### Upload
- `POST /api/upload/pdf` - Upload and process PDF
- `POST /api/upload/balance` - Add account balance

## Database Schema

### transactions
- id, date, post_date, amount, description
- category, subcategory, account_type, transaction_type
- card_number, reference_number, frequency
- month, year, created_at

### account_balances
- id, account_name, balance, month, year, updated_at

### merchant_mappings
- id, merchant_pattern, category, subcategory, frequency, created_at

### statement_files
- id, filename, file_path, month, year, uploaded_at

## Development

The project uses ES modules. Make sure Node.js version 14+ is installed.

## Next Steps

- Implement PDF transaction extraction
- Build dashboard charts with Chart.js
- Add transaction editing capabilities
- Implement duplicate detection
- Add data validation

