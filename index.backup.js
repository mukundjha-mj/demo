import express from "express";
import { createProxyMiddleware } from "http-proxy-middleware";
import cache from "apicache";
import helmet from "helmet";
import compression from "compression";
import rateLimit from "express-rate-limit";

// Environment variables with defaults
const PORT = process.env.PORT || 5000;
const NODE_ENV = process.env.NODE_ENV || "development";
const TARGET_URL = process.env.TARGET_URL || "https://app.landingsite.ai";
const WEBSITE_ID = process.env.WEBSITE_ID || "c34a1151-befe-4833-8b36-86270f377864";
const CACHE_DURATION = process.env.CACHE_DURATION || "10 minutes";
const RATE_LIMIT_WINDOW = parseInt(process.env.RATE_LIMIT_WINDOW || "900000"); // 15 min
const RATE_LIMIT_MAX = parseInt(process.env.RATE_LIMIT_MAX || "100");

const app = express();

// Trust proxy for rate limiting behind reverse proxies (Nginx, etc.)
app.set("trust proxy", 1);

// Security middleware
app.use(helmet({
  contentSecurityPolicy: false, // Disable for proxy to work properly
  crossOriginEmbedderPolicy: false,
}));

// Compression middleware
app.use(compression());

// Rate limiting
const limiter = rateLimit({
  windowMs: RATE_LIMIT_WINDOW,
  max: RATE_LIMIT_MAX,
  message: "Too many requests from this IP, please try again later.",
  standardHeaders: true,
  legacyHeaders: false,
});
app.use(limiter);

// Request logging middleware
app.use((req, res, next) => {
  const start = Date.now();
  res.on("finish", () => {
    const duration = Date.now() - start;
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.url} ${res.statusCode} - ${duration}ms`);
  });
  next();
});

// Parse JSON bodies
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// In-memory storage for generated URLs (in production, use Redis/Database)
const urlMappings = new Map();

// Generate short ID
const generateShortId = () => {
  return Math.random().toString(36).substring(2, 8);
};

// Health check endpoint
app.get("/health", (req, res) => {
  res.status(200).json({
    status: "healthy",
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
    environment: NODE_ENV,
    totalUrls: urlMappings.size,
  });
});

// Homepage - Simple form to create shareable URLs
app.get("/", (req, res) => {
  const html = `
<!DOCTYPE html>
<html lang="hi">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Website Preview URL Generator</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
    }
    .container {
      background: white;
      padding: 40px;
      border-radius: 20px;
      box-shadow: 0 20px 60px rgba(0,0,0,0.3);
      max-width: 500px;
      width: 100%;
    }
    h1 {
      color: #333;
      margin-bottom: 10px;
      font-size: 28px;
    }
    p {
      color: #666;
      margin-bottom: 30px;
    }
    .form-group {
      margin-bottom: 20px;
    }
    label {
      display: block;
      margin-bottom: 8px;
      color: #333;
      font-weight: 500;
    }
    input[type="text"] {
      width: 100%;
      padding: 12px 16px;
      border: 2px solid #e0e0e0;
      border-radius: 8px;
      font-size: 16px;
      transition: border-color 0.3s;
    }
    input[type="text"]:focus {
      outline: none;
      border-color: #667eea;
    }
    button {
      width: 100%;
      padding: 14px;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: white;
      border: none;
      border-radius: 8px;
      font-size: 16px;
      font-weight: 600;
      cursor: pointer;
      transition: transform 0.2s, box-shadow 0.2s;
    }
    button:hover {
      transform: translateY(-2px);
      box-shadow: 0 5px 20px rgba(102, 126, 234, 0.4);
    }
    button:active {
      transform: translateY(0);
    }
    button:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }
    .result {
      margin-top: 20px;
      padding: 20px;
      background: #f0f7ff;
      border-radius: 8px;
      display: none;
    }
    .result.visible {
      display: block;
      animation: slideIn 0.3s ease-out;
    }
    @keyframes slideIn {
      from {
        opacity: 0;
        transform: translateY(-10px);
      }
      to {
        opacity: 1;
        transform: translateY(0);
      }
    }
    .url-container {
      display: flex;
      gap: 10px;
      margin-top: 10px;
      align-items: center;
    }
    .url-display {
      flex: 1;
      padding: 10px;
      background: white;
      border: 2px solid #667eea;
      border-radius: 6px;
      font-family: 'Courier New', monospace;
      font-size: 14px;
      word-break: break-all;
    }
    .copy-button {
      padding: 10px 20px;
      background: #667eea;
      color: white;
      border: none;
      border-radius: 6px;
      cursor: pointer;
      font-weight: 600;
      white-space: nowrap;
      width: auto;
      font-size: 14px;
    }
    .copy-button:hover {
      background: #5568d3;
    }
    .copy-button.copied {
      background: #10b981;
    }
    .message {
      color: #10b981;
      font-weight: 600;
      margin-top: 10px;
      display: none;
    }
    .message.visible {
      display: block;
    }
  </style>
</head>
<body>
  <div class="container">
    <h1>🌐 Website Preview URL Generator</h1>
    <p>Apni website ID enter karo aur shareable URL pao!</p>
    
    <form id="urlForm">
      <div class="form-group">
        <label for="websiteId">Website ID:</label>
        <input 
          type="text" 
          id="websiteId" 
          name="websiteId" 
          placeholder="e.g., c34a1151-befe-4833-8b36-86270f377864"
          required
        />
      </div>
      <button type="submit" id="submitBtn">✨ Shareable URL Banao</button>
    </form>

    <div id="result" class="result">
      <strong>🎉 Aapka shareable URL:</strong>
      <div class="url-container">
        <div class="url-display" id="shareableUrl"></div>
        <button class="copy-button" id="copyBtn" type="button">Copy</button>
      </div>
      <div class="message" id="copyMessage">✓ URL Copied!</div>
    </div>
  </div>

  <script>
    const form = document.getElementById('urlForm');
    const resultDiv = document.getElementById('result');
    const shareableUrlDiv = document.getElementById('shareableUrl');
    const copyBtn = document.getElementById('copyBtn');
    const copyMessage = document.getElementById('copyMessage');
    const submitBtn = document.getElementById('submitBtn');

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      
      const websiteId = document.getElementById('websiteId').value.trim();
      
      if (!websiteId) {
        alert('Please enter a Website ID');
        return;
      }

      submitBtn.disabled = true;
      submitBtn.textContent = '⏳ Creating...';

      try {
        const response = await fetch('/api/create-url', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ websiteId }),
        });

        const data = await response.json();
        console.log('Response:', data);
        
        if (response.ok && data.success) {
          shareableUrlDiv.textContent = data.shareableUrl;
          resultDiv.classList.add('visible');
          copyMessage.classList.remove('visible');
        } else {
          alert('Error: ' + (data.message || 'Failed to create URL'));
        }
      } catch (error) {
        console.error('Request failed:', error);
        alert('Request failed: ' + error.message);
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = '✨ Shareable URL Banao';
      }
    });

    copyBtn.addEventListener('click', () => {
      const urlText = shareableUrlDiv.textContent;
      
      if (navigator.clipboard) {
        navigator.clipboard.writeText(urlText).then(() => {
          showCopySuccess();
        }).catch(() => {
          fallbackCopy(urlText);
        });
      } else {
        fallbackCopy(urlText);
      }
    });

    function fallbackCopy(text) {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      showCopySuccess();
    }

    function showCopySuccess() {
      copyBtn.classList.add('copied');
      copyBtn.textContent = '✓ Copied!';
      copyMessage.classList.add('visible');
      
      setTimeout(() => {
        copyBtn.classList.remove('copied');
        copyBtn.textContent = 'Copy';
        copyMessage.classList.remove('visible');
      }, 2000);
    }
  </script>
</body>
</html>
  `;
  res.send(html);
});

// API endpoint to create shareable URL
app.post("/api/create-url", (req, res) => {
  const { websiteId } = req.body;

  if (!websiteId || typeof websiteId !== 'string' || websiteId.trim().length === 0) {
    return res.status(400).json({
      error: "Bad Request",
      message: "Website ID required hai",
    });
  }

  const shortId = generateShortId();
  const baseUrl = `${req.protocol}://${req.get('host')}`;
  const shareableUrl = `${baseUrl}/preview/${shortId}`;

  // Store mapping
  urlMappings.set(shortId, websiteId.trim());

  console.log(`[${new Date().toISOString()}] Created URL: ${shortId} -> ${websiteId}`);

  res.json({
    })
    label {
      display: block;
      margin-bottom: 8px;
      color: #333;
      font-weight: 500;
    }
    input[type="text"] {
      width: 100%;
      padding: 12px 16px;
      border: 2px solid #e0e0e0;
      border-radius: 8px;
      font-size: 16px;
      transition: border-color 0.3s;
    }
    input[type="text"]:focus {
      outline: none;
      border-color: #667eea;
    }
    button {
      width: 100%;
      padding: 14px;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: white;
      border: none;
      border-radius: 8px;
      font-size: 16px;
      font-weight: 600;
      cursor: pointer;
      transition: transform 0.2s, box-shadow 0.2s;
    }
    button:hover {
      transform: translateY(-2px);
      box-shadow: 0 5px 20px rgba(102, 126, 234, 0.4);
    }
    button:active {
      transform: translateY(0);
    }
    #result {
      margin-top: 20px;
      padding: 20px;
      background: #f0f7ff;
      border-radius: 8px;
      display: none;
    }
    #result.show {
      display: block;
    }
    .url-box {
      display: flex;
      gap: 10px;
      margin-top: 10px;
      align-items: center;
    }
    .url-input {
      flex: 1;
      padding: 10px;
      background: white;
      border: 2px solid #667eea;
      border-radius: 6px;
      font-family: monospace;
      font-size: 14px;
      user-select: all;
    }
    .copy-btn {
      padding: 10px 20px;
      background: #667eea;
      color: white;
      border: none;
      border-radius: 6px;
      cursor: pointer;
      font-weight: 600;
      white-space: nowrap;
    }
    .copy-btn:hover {
      background: #5568d3;
    }
    .copy-btn:active {
      transform: scale(0.95);
    }
    .success {
      color: #10b981;
      font-weight: 600;
      margin-top: 10px;
      display: none;
    }
    .success.show {
      display: block;
    }
    .error {
      color: #ef4444;
      font-weight: 600;
      margin-top: 10px;
    }
  </style>
</head>
<body>
  <div class="container">
    <h1>🌐 Website Preview URL Generator</h1>
    <p>Apni website ID enter karo aur shareable URL pao!</p>
    
    <form id="urlForm">
      <div class="form-group">
        <label for="websiteId">Website ID:</label>
        <input 
          type="text" 
          id="websiteId" 
          name="websiteId" 
          placeholder="e.g., c34a1151-befe-4833-8b36-86270f377864"
          required
        />
      </div>
      <button type="submit">✨ Shareable URL Banao</button>
    </form>

    <div id="result">
      <strong>🎉 Aapka shareable URL:</strong>
      <div class="url-box">
        <input type="text" class="url-input" id="shareableUrl" readonly />
        <button class="copy-btn" type="button" onclick="copyUrl()">Copy</button>
      </div>
      <div class="success" id="copyMessage">✓ URL Copied to Clipboard!</div>
    </div>
  </div>

  <script>
    const form = document.getElementById('urlForm');
    const result = document.getElementById('result');
    const shareableUrlInput = document.getElementById('shareableUrl');
    const copyMessage = document.getElementById('copyMessage');

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const websiteId = document.getElementById('websiteId').value.trim();
      
      if (!websiteId) {
        alert('Please enter a Website ID');
        return;
      }

      try {
        const response = await fetch('/api/create-url', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ websiteId }),
        });

        const data = await response.json();
        
        if (response.ok && data.success) {
          shareableUrlInput.value = data.shareableUrl;
          result.classList.add('show');
          copyMessage.classList.remove('show');
          console.log('URL Created:', data.shareableUrl);
        } else {
          alert('Error: ' + (data.message || 'Failed to create URL'));
        }
      } catch (error) {
        console.error('Request failed:', error);
        alert('Request failed: ' + error.message);
      }
    });

    function copyUrl() {
      const urlInput = document.getElementById('shareableUrl');
      urlInput.select();
      urlInput.setSelectionRange(0, 99999); // For mobile devices
      
      // Modern clipboard API
      if (navigator.clipboard) {
        navigator.clipboard.writeText(urlInput.value).then(() => {
          copyMessage.classList.add('show');
          setTimeout(() => {
            copyMessage.classList.remove('show');
          }, 3000);
        }).catch(err => {
          console.error('Failed to copy:', err);
          // Fallback
          document.execCommand('copy');
          copyMessage.classList.add('show');
          setTimeout(() => {
            copyMessage.classList.remove('show');
          }, 3000);
        });
      } else {
        // Fallback for older browsers
        document.execCommand('copy');
        copyMessage.classList.add('show');
        setTimeout(() => {
          copyMessage.classList.remove('show');
        }, 3000);
      }
    }
  </script>
</body>
</html>
  `;
  res.send(html);
});

// API endpoint to create shareable URL
app.post("/api/create-url", (req, res) => {
  const { websiteId } = req.body;

  if (!websiteId || typeof websiteId !== 'string' || websiteId.trim().length === 0) {
    return res.status(400).json({
      error: "Bad Request",
      message: "Website ID required hai",
    });
  }

  const shortId = generateShortId();
  const baseUrl = `${req.protocol}://${req.get('host')}`;
  const shareableUrl = `${baseUrl}/preview/${shortId}`;

  // Store mapping
  urlMappings.set(shortId, websiteId.trim());

  console.log(`[${new Date().toISOString()}] Created URL: ${shortId} -> ${websiteId}`);

  res.json({
    success: true,
    shareableUrl,
    shortId,
    websiteId: websiteId.trim(),
  });
});

// List all created URLs (admin endpoint)
app.get("/api/urls", (req, res) => {
  const urls = Array.from(urlMappings.entries()).map(([shortId, websiteId]) => ({
    shortId,
    websiteId,
    url: `${req.protocol}://${req.get('host')}/preview/${shortId}`,
  }));

  res.json({
    total: urls.length,
    urls,
  });
});

// Cache middleware configuration
const onlyStatus200 = (req, res) => res.statusCode === 200;
const cacheMiddleware = cache.middleware(CACHE_DURATION, onlyStatus200);

// Dynamic proxy for shareable URLs
app.use("/preview/:shortId", cacheMiddleware, (req, res, next) => {
  const { shortId } = req.params;
  const websiteId = urlMappings.get(shortId);

  if (!websiteId) {
    return res.status(404).json({
      error: "Not Found",
      message: "Ye URL exist nahi karta",
    });
  }

  // Create dynamic proxy for this specific website ID
  const proxyMiddleware = createProxyMiddleware({
    target: TARGET_URL,
    changeOrigin: true,
    pathRewrite: {
      [`^/preview/${shortId}`]: `/website-preview?id=${websiteId}`,
    },
    onError: (err, req, res) => {
      console.error(`[${new Date().toISOString()}] Proxy Error:`, err.message);
      res.status(502).json({
        error: "Bad Gateway",
        message: "Proxy server mein error aaya",
      });
    },
    onProxyRes: (proxyRes, req, res) => {
      if (NODE_ENV === "development") {
        console.log(`[${new Date().toISOString()}] Proxy response: ${proxyRes.statusCode} for ${websiteId}`);
      }
    },
    logLevel: NODE_ENV === "development" ? "debug" : "warn",
  });

  proxyMiddleware(req, res, next);
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    error: "Not Found",
    message: "The requested resource was not found",
  });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error(`[${new Date().toISOString()}] Error:`, err);
  res.status(err.status || 500).json({
    error: err.name || "Internal Server Error",
    message: NODE_ENV === "production" ? "An error occurred" : err.message,
  });
});

// Start server
const server = app.listen(PORT, () => {
  console.log(`[${new Date().toISOString()}] Server running in ${NODE_ENV} mode`);
  console.log(`[${new Date().toISOString()}] Listening on http://localhost:${PORT}`);
  console.log(`[${new Date().toISOString()}] Proxying to ${TARGET_URL}`);
  console.log(`[${new Date().toISOString()}] Health check available at http://localhost:${PORT}/health`);
});

// Graceful shutdown
const shutdown = (signal) => {
  console.log(`\n[${new Date().toISOString()}] ${signal} received, shutting down gracefully...`);
  
  server.close(() => {
    console.log(`[${new Date().toISOString()}] Server closed`);
    process.exit(0);
  });

  // Force shutdown after 10 seconds
  setTimeout(() => {
    console.error(`[${new Date().toISOString()}] Forced shutdown after timeout`);
    process.exit(1);
  }, 10000);
};

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

// Handle uncaught exceptions
process.on("uncaughtException", (err) => {
  console.error(`[${new Date().toISOString()}] Uncaught Exception:`, err);
  process.exit(1);
});

process.on("unhandledRejection", (reason, promise) => {
  console.error(`[${new Date().toISOString()}] Unhandled Rejection at:`, promise, "reason:", reason);
  process.exit(1);
});
