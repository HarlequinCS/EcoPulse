// ============================================
// EcoPulse Login System
// Session-based Authentication
// ============================================

// Configuration
const AUTH_CONFIG = {
    // Default credentials (in production, this should be handled server-side)
    credentials: {
        username: 'EcoPulse',
        password: 'EcoPulseAdmin'
    },
    sessionKey: 'ecopulse_authenticated',
    sessionTimestamp: 'ecopulse_session_time'
};

// DOM Elements
const elements = {
    startButton: document.getElementById('startButton'),
    loginModal: document.getElementById('loginModal'),
    closeModal: document.getElementById('closeModal'),
    loginForm: document.getElementById('loginForm'),
    username: document.getElementById('username'),
    password: document.getElementById('password'),
    togglePassword: document.getElementById('togglePassword'),
    submitButton: document.getElementById('submitButton'),
    submitLoader: document.getElementById('submitLoader'),
    errorMessage: document.getElementById('errorMessage'),
    particleCanvas: document.getElementById('particleCanvas'),
    particlesContainer: document.getElementById('particles')
};

// Check if already authenticated
function checkAuthentication() {
    const isAuthenticated = sessionStorage.getItem(AUTH_CONFIG.sessionKey);
    const sessionTime = sessionStorage.getItem(AUTH_CONFIG.sessionTimestamp);
    
    if (isAuthenticated === 'true' && sessionTime) {
        // Check if session is still valid (24 hours)
        const now = Date.now();
        const sessionStart = parseInt(sessionTime);
        const sessionDuration = 24 * 60 * 60 * 1000; // 24 hours
        
        if (now - sessionStart < sessionDuration) {
            // Redirect to dashboard
            window.location.href = 'index.html';
            return true;
        } else {
            // Session expired
            clearSession();
        }
    }
    return false;
}

// Initialize
function init() {
    // Check authentication on load
    if (checkAuthentication()) {
        return;
    }
    
    // Initialize particles
    initParticles();
    
    // Initialize event listeners
    initEventListeners();
    
    // Add entrance animation
    animateEntrance();
}

// Initialize event listeners
function initEventListeners() {
    // Start button click
    if (elements.startButton) {
        elements.startButton.addEventListener('click', () => {
            showLoginModal();
            createRippleEffect(elements.startButton);
        });
    }
    
    // Close modal
    if (elements.closeModal) {
        elements.closeModal.addEventListener('click', hideLoginModal);
    }
    
    // Close modal on backdrop click
    if (elements.loginModal) {
        elements.loginModal.addEventListener('click', (e) => {
            if (e.target === elements.loginModal) {
                hideLoginModal();
            }
        });
    }
    
    // Close modal on Escape key
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && elements.loginModal.classList.contains('active')) {
            hideLoginModal();
        }
    });
    
    // Password toggle
    if (elements.togglePassword) {
        elements.togglePassword.addEventListener('click', togglePasswordVisibility);
    }
    
    // Form submission
    if (elements.loginForm) {
        elements.loginForm.addEventListener('submit', handleLogin);
    }
    
    // Input focus effects
    if (elements.username) {
        elements.username.addEventListener('focus', () => {
            elements.username.parentElement.classList.add('focused');
        });
        elements.username.addEventListener('blur', () => {
            elements.username.parentElement.classList.remove('focused');
        });
    }
    
    if (elements.password) {
        elements.password.addEventListener('focus', () => {
            elements.password.parentElement.parentElement.classList.add('focused');
        });
        elements.password.addEventListener('blur', () => {
            elements.password.parentElement.parentElement.classList.remove('focused');
        });
    }
}

// Show login modal
function showLoginModal() {
    if (elements.loginModal) {
        elements.loginModal.classList.add('active');
        document.body.style.overflow = 'hidden';
        
        // Focus on username input
        setTimeout(() => {
            if (elements.username) {
                elements.username.focus();
            }
        }, 300);
    }
}

// Hide login modal
function hideLoginModal() {
    if (elements.loginModal) {
        elements.loginModal.classList.remove('active');
        document.body.style.overflow = '';
        
        // Clear form
        if (elements.loginForm) {
            elements.loginForm.reset();
        }
        hideError();
    }
}

// Toggle password visibility
function togglePasswordVisibility() {
    if (elements.password) {
        const type = elements.password.getAttribute('type') === 'password' ? 'text' : 'password';
        elements.password.setAttribute('type', type);
        
        // Update icon
        if (elements.togglePassword) {
            const svg = elements.togglePassword.querySelector('svg');
            if (svg) {
                if (type === 'text') {
                    svg.innerHTML = `
                        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/>
                        <line x1="1" y1="1" x2="23" y2="23"/>
                    `;
                } else {
                    svg.innerHTML = `
                        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                        <circle cx="12" cy="12" r="3"/>
                    `;
                }
            }
        }
    }
}

// Handle login
async function handleLogin(e) {
    e.preventDefault();
    
    const username = elements.username?.value.trim();
    const password = elements.password?.value;
    
    // Validate inputs
    if (!username || !password) {
        showError('Please fill in all fields');
        return;
    }
    
    // Show loading state
    setLoadingState(true);
    hideError();
    
    // Simulate authentication delay (in production, this would be an API call)
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    // Check credentials
    if (username === AUTH_CONFIG.credentials.username && 
        password === AUTH_CONFIG.credentials.password) {
        
        // Set session
        setSession();
        
        // Show success animation
        showSuccessAnimation();
        
        // Redirect to dashboard after short delay
        setTimeout(() => {
            window.location.href = 'index.html';
        }, 500);
        
    } else {
        // Show error
        setLoadingState(false);
        showError('Invalid username or password. Please try again.');
        
        // Shake animation
        elements.loginForm.classList.add('shake');
        setTimeout(() => {
            elements.loginForm.classList.remove('shake');
        }, 500);
        
        // Clear password
        if (elements.password) {
            elements.password.value = '';
            elements.password.focus();
        }
    }
}

// Set session
function setSession() {
    sessionStorage.setItem(AUTH_CONFIG.sessionKey, 'true');
    sessionStorage.setItem(AUTH_CONFIG.sessionTimestamp, Date.now().toString());
}

// Clear session
function clearSession() {
    sessionStorage.removeItem(AUTH_CONFIG.sessionKey);
    sessionStorage.removeItem(AUTH_CONFIG.sessionTimestamp);
}

// Show error message
function showError(message) {
    if (elements.errorMessage) {
        elements.errorMessage.textContent = message;
        elements.errorMessage.classList.add('show');
    }
}

// Hide error message
function hideError() {
    if (elements.errorMessage) {
        elements.errorMessage.classList.remove('show');
    }
}

// Set loading state
function setLoadingState(loading) {
    if (elements.submitButton) {
        if (loading) {
            elements.submitButton.classList.add('loading');
            elements.submitButton.disabled = true;
            if (elements.submitLoader) {
                elements.submitLoader.classList.add('active');
            }
        } else {
            elements.submitButton.classList.remove('loading');
            elements.submitButton.disabled = false;
            if (elements.submitLoader) {
                elements.submitLoader.classList.remove('active');
            }
        }
    }
}

// Show success animation
function showSuccessAnimation() {
    if (elements.submitButton) {
        elements.submitButton.style.background = 'linear-gradient(135deg, #48bb78 0%, #20c997 100%)';
        elements.submitButton.innerHTML = '<span>✓ Success!</span>';
    }
}

// Create ripple effect
function createRippleEffect(button) {
    const ripple = document.createElement('div');
    ripple.className = 'button-ripple';
    
    const rect = button.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height);
    ripple.style.width = ripple.style.height = size + 'px';
    ripple.style.left = (rect.width / 2 - size / 2) + 'px';
    ripple.style.top = (rect.height / 2 - size / 2) + 'px';
    
    button.appendChild(ripple);
    
    setTimeout(() => {
        ripple.remove();
    }, 600);
}

// Initialize particles animation
function initParticles() {
    if (!elements.particleCanvas) return;
    
    const canvas = elements.particleCanvas;
    const ctx = canvas.getContext('2d');
    
    // Set canvas size
    function resizeCanvas() {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
    }
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);
    
    // Particle system
    const particles = [];
    const particleCount = 50;
    
    class Particle {
        constructor() {
            this.reset();
        }
        
        reset() {
            this.x = Math.random() * canvas.width;
            this.y = Math.random() * canvas.height;
            this.size = Math.random() * 3 + 1;
            this.speedX = (Math.random() - 0.5) * 0.5;
            this.speedY = (Math.random() - 0.5) * 0.5;
            this.opacity = Math.random() * 0.5 + 0.2;
        }
        
        update() {
            this.x += this.speedX;
            this.y += this.speedY;
            
            if (this.x < 0 || this.x > canvas.width) this.speedX *= -1;
            if (this.y < 0 || this.y > canvas.height) this.speedY *= -1;
        }
        
        draw() {
            ctx.beginPath();
            ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(32, 201, 151, ${this.opacity})`;
            ctx.fill();
            
            // Glow effect
            ctx.shadowBlur = 10;
            ctx.shadowColor = 'rgba(32, 201, 151, 0.5)';
            ctx.fill();
            ctx.shadowBlur = 0;
        }
    }
    
    // Create particles
    for (let i = 0; i < particleCount; i++) {
        particles.push(new Particle());
    }
    
    // Animation loop
    function animate() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        
        particles.forEach(particle => {
            particle.update();
            particle.draw();
        });
        
        requestAnimationFrame(animate);
    }
    
    animate();
}

// Animate entrance
function animateEntrance() {
    const content = document.querySelector('.login-content');
    if (content) {
        content.style.opacity = '0';
        content.style.transform = 'translateY(30px)';
        
        setTimeout(() => {
            content.style.transition = 'all 0.8s ease-out';
            content.style.opacity = '1';
            content.style.transform = 'translateY(0)';
        }, 100);
    }
}

// Initialize on DOM ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}
