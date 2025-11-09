# Express Proxy Server - Shareable URL Generator

Ek production-ready Express proxy server jo website preview ke liye shareable URLs banata hai.

## Features

- ✅ Website ID se shareable URL generation
- ✅ Beautiful web interface (Hindi support)
- ✅ Response caching (10-minute default)
- ✅ Rate limiting to prevent abuse
- ✅ Security headers with Helmet
- ✅ Response compression
- ✅ Health check endpoint
- ✅ Graceful shutdown
- ✅ Error handling and logging
- ✅ PM2 cluster mode support
- ✅ Environment-based configuration

## Kaise Use Karein

### Installation

```bash
npm install
```

### Development Mode

```bash
npm run dev
```

Server start ho jayega: http://localhost:5000

### Website ID se Shareable URL Kaise Banaye

**Option 1: Web Interface (Easy)**

1. Browser mein jao: http://localhost:5000
2. Apni website ID enter karo
3. "Shareable URL Banao" button click karo
4. URL copy karo aur share karo!

**Option 2: API (For Developers)**

```bash
curl -X POST http://localhost:5000/api/create-url \
  -H "Content-Type: application/json" \
  -d '{"websiteId": "your-website-id-here"}'
```

Response:
```json
{
  "success": true,
  "shareableUrl": "http://localhost:5000/preview/abc123",
  "shortId": "abc123",
  "websiteId": "your-website-id-here"
}
```

## Configuration

Copy `.env.example` to `.env` and customize:

```bash
cp .env.example .env
```

### Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | Server port | `5000` |
| `NODE_ENV` | Environment mode | `development` |
| `TARGET_URL` | Proxy target URL | `https://app.landingsite.ai` |
| `WEBSITE_ID` | Website ID for preview | `c34a1151-befe-4833-8b36-86270f377864` |
| `CACHE_DURATION` | Cache duration | `10 minutes` |
| `RATE_LIMIT_WINDOW` | Rate limit window (ms) | `900000` (15 min) |
| `RATE_LIMIT_MAX` | Max requests per window | `100` |

## Usage

### Development

```bash
npm run dev
```

### Production (Single Instance)

```bash
npm start
```

### Production (PM2 Cluster Mode)

```bash
# Start cluster
npm run start:pm2

# Stop cluster
npm run stop:pm2

# Restart cluster
npm run restart:pm2

# View logs
npm run logs:pm2
```

## Endpoints

- `GET /` - Web interface (form to create URLs)
- `GET /health` - Health check endpoint
- `POST /api/create-url` - Create shareable URL (JSON: `{websiteId: "..."}`)
- `GET /api/urls` - List all created URLs
- `GET /preview/:shortId` - Access website preview (cached)

## Example Flow

1. User website ID dalta hai: `c34a1151-befe-4833-8b36-86270f377864`
2. System generate karta hai: `http://localhost:5000/preview/a1b2c3`
3. Jab koi `/preview/a1b2c3` visit karta hai, wo original website preview ko proxy kar deta hai
4. Response cached rehta hai 10 minutes ke liye (fast loading)

## Health Check Response

```json
{
  "status": "healthy",
  "uptime": 123.456,
  "timestamp": "2025-11-09T12:00:00.000Z",
  "environment": "production"
}
```

## Production Deployment

1. Install dependencies: `npm install --production`
2. Set environment variables
3. Run with PM2: `npm run start:pm2`
4. Set up reverse proxy (Nginx/Apache) if needed
5. Configure SSL/TLS certificates
6. Set up monitoring and alerts

## Security Features

- **Helmet**: Security headers
- **Rate Limiting**: Prevents abuse
- **Compression**: Reduces bandwidth
- **Error Handling**: Graceful error responses
- **Graceful Shutdown**: Proper cleanup on exit

## License

ISC
