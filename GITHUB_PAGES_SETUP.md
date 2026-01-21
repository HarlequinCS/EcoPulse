# 🚀 GitHub Pages Deployment Guide

This guide will help you deploy EcoPulse to GitHub Pages.

## 📋 Prerequisites

- GitHub account: [HarlequinCS](https://github.com/HarlequinCS)
- Repository: [EcoPulse](https://github.com/HarlequinCS/EcoPulse)

## 🔧 Setup Steps

### 1. Enable GitHub Pages

1. Go to your repository: https://github.com/HarlequinCS/EcoPulse
2. Click **Settings** tab
3. Scroll down to **Pages** section (left sidebar)
4. Under **Source**, select:
   - **Branch**: `main` (or `master`)
   - **Folder**: `/ (root)`
5. Click **Save**

### 2. Your Site URL

Once enabled, your site will be available at:
**https://harlequincs.github.io/EcoPulse/**

### 3. Custom Domain (Optional)

If you want to use a custom domain:
1. In Pages settings, add your custom domain
2. Update DNS records as instructed
3. Update all URLs in the project files

## ✅ Files Already Configured

All SEO files have been updated with your GitHub Pages URL:
- ✅ `index.html` - All meta tags and structured data
- ✅ `sitemap.xml` - All URLs updated
- ✅ `robots.txt` - Sitemap URL updated
- ✅ `security.txt` - GitHub references
- ✅ Structured data includes GitHub repo link

## 📁 File Structure for GitHub Pages

```
EcoPulse/
├── index.html          # Main page (required)
├── styles.css          # Stylesheet
├── script.js           # JavaScript
├── favicon.ico         # Favicon
├── site.webmanifest    # PWA manifest
├── robots.txt          # SEO
├── sitemap.xml         # SEO
├── browserconfig.xml   # Windows tiles
├── security.txt        # Security policy
├── .htaccess           # (Not used on GitHub Pages)
└── assets/
    ├── 1.png
    ├── android-chrome-192x192.png
    ├── android-chrome-512x512.png
    ├── apple-touch-icon.png
    ├── favicon-32x32.png
    └── favicon-16x16.png
```

## 🔍 Important Notes

### GitHub Pages Limitations

1. **No Server-Side Processing**: GitHub Pages only serves static files
   - ✅ Your dashboard works perfectly (it's all client-side)
   - ✅ MQTT WebSocket connections work fine

2. **HTTPS**: GitHub Pages automatically provides HTTPS
   - ✅ Your site will be secure
   - ✅ MQTT WebSocket (wss://) will work

3. **No .htaccess**: GitHub Pages doesn't support Apache .htaccess
   - The `.htaccess` file is included but won't be used
   - GitHub Pages handles caching automatically

### MQTT Connection

Your MQTT broker connection will work perfectly:
- ✅ WebSocket connections (wss://) are supported
- ✅ CORS is handled by the broker
- ✅ No server-side code needed

## 🚀 Deployment Checklist

- [ ] Push all files to GitHub repository
- [ ] Enable GitHub Pages in repository settings
- [ ] Wait 1-2 minutes for initial deployment
- [ ] Visit https://harlequincs.github.io/EcoPulse/
- [ ] Test MQTT connection
- [ ] Verify all images load correctly
- [ ] Test on mobile devices
- [ ] Submit sitemap to Google Search Console

## 📊 SEO Submission

After deployment:

1. **Google Search Console**
   - Add property: https://harlequincs.github.io/EcoPulse/
   - Submit sitemap: https://harlequincs.github.io/EcoPulse/sitemap.xml

2. **Bing Webmaster Tools**
   - Add site and submit sitemap

3. **Verify Meta Tags**
   - Use: https://metatags.io/
   - Enter: https://harlequincs.github.io/EcoPulse/

## 🔗 Quick Links

- **Live Site**: https://harlequincs.github.io/EcoPulse/
- **Repository**: https://github.com/HarlequinCS/EcoPulse
- **GitHub Pages Docs**: https://docs.github.com/en/pages

## 🐛 Troubleshooting

### Site Not Loading
- Check repository is public (or you have Pages enabled for private repos)
- Verify `index.html` is in root directory
- Wait 5-10 minutes after enabling Pages

### Images Not Loading
- Ensure all image paths are relative (e.g., `assets/1.png`)
- Check file names match exactly (case-sensitive)

### MQTT Not Connecting
- Verify broker URL is correct
- Check browser console for errors
- Ensure WebSocket connections are allowed

## 📝 Next Steps

1. **Add README.md** with project description
2. **Add LICENSE** file (MIT recommended)
3. **Create GitHub Actions** for automated deployment (optional)
4. **Add GitHub Topics** for discoverability:
   - `iot`
   - `esp32`
   - `mqtt`
   - `dashboard`
   - `plant-monitoring`
   - `smart-agriculture`

---

**Your site is ready!** 🎉

Once GitHub Pages is enabled, your dashboard will be live at:
**https://harlequincs.github.io/EcoPulse/**
