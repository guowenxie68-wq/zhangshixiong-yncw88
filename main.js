// 主JavaScript文件，增强网站交互功能

// FAQ 手风琴优先注册：独立监听 + 独立容错
// 原先它被放在页面主 DOMContentLoaded 回调的最后一行，前面任何一处脚本异常都会导致 FAQ 完全失效。
// 这里提前单独注册，并用 try/catch 兜底，确保 FAQ 不受其他交互逻辑影响。
document.addEventListener('DOMContentLoaded', function () {
    try {
        initFaqAccordion();
    } catch (err) {
        console.error('[FAQ] 初始化失败：', err);
    }
});

// 等待DOM加载完成
document.addEventListener('DOMContentLoaded', function() {
    // 导航栏滚动效果增强
    const navbar = document.getElementById('navbar');
    const backToTop = document.getElementById('back-to-top');
    const navLinks = document.querySelectorAll('nav a');
    
    // 平滑滚动到锚点
    document.querySelectorAll('a[href^="#"]').forEach(anchor => {
        anchor.addEventListener('click', function (e) {
            e.preventDefault();
            
            // 关闭移动菜单
            const mobileMenu = document.getElementById('mobile-menu');
            const menuToggle = document.getElementById('menu-toggle');
            
            if (mobileMenu && menuToggle && !mobileMenu.classList.contains('hidden')) {
                mobileMenu.classList.add('hidden');
                menuToggle.innerHTML = '<i class="fa fa-bars text-2xl" aria-hidden="true"></i>';
                menuToggle.setAttribute('aria-expanded', 'false');
                menuToggle.setAttribute('aria-label', '展开导航菜单');
                document.body.classList.remove('overflow-hidden');
            }
            
            const targetId = this.getAttribute('href');
            
            // 如果是回到顶部按钮
            if (targetId === '#back-to-top') {
                window.scrollTo({
                    top: 0,
                    behavior: 'smooth'
                });
                return;
            }
            
            const targetElement = document.querySelector(targetId);
            
            if (targetElement) {
                // 计算目标位置，考虑导航栏高度
                const targetPosition = targetElement.getBoundingClientRect().top + window.pageYOffset - 80;
                
                window.scrollTo({
                    top: targetPosition,
                    behavior: 'smooth'
                });
            }
        });
    });
    
    // 滚动监听事件
    window.addEventListener('scroll', function() {
        // 导航栏样式变化
        if (navbar) {
            if (window.scrollY > 50) {
                navbar.classList.add('shadow-md');
                navbar.classList.add('py-2');
                navbar.classList.remove('py-4');
            } else {
                navbar.classList.remove('shadow-md');
                navbar.classList.remove('py-2');
                navbar.classList.add('py-4');
            }
        }
        
        // 返回顶部按钮显示/隐藏
        // 空值保护：HTML 中可能不存在 id="back-to-top" 的元素，
        // 此时 backToTop 为 null，直接操作 classList 会抛 TypeError 并中断后续逻辑
        if (backToTop) {
            if (window.scrollY > 300) {
                backToTop.classList.remove('opacity-0', 'invisible');
                backToTop.classList.add('opacity-100', 'visible');
            } else {
                backToTop.classList.add('opacity-0', 'invisible');
                backToTop.classList.remove('opacity-100', 'visible');
            }
        }
        
        // 高亮当前导航项
        const sections = document.querySelectorAll('section');
        
        sections.forEach(section => {
            const sectionTop = section.offsetTop - 100;
            const sectionHeight = section.offsetHeight;
            const sectionId = section.getAttribute('id');
            
            if (window.scrollY >= sectionTop && window.scrollY < sectionTop + sectionHeight) {
                navLinks.forEach(link => {
                    link.classList.remove('text-primary');
                    if (link.getAttribute('href') === '#' + sectionId) {
                        link.classList.add('text-primary');
                    }
                });
            }
        });
        
        // 滚动动画
        animateOnScroll();
    });
    
    // 移动菜单切换
    const menuToggle = document.getElementById('menu-toggle');
    const mobileMenu = document.getElementById('mobile-menu');
    
    if (menuToggle && mobileMenu) {
        menuToggle.addEventListener('click', function() {
            mobileMenu.classList.toggle('hidden');
            const open = !mobileMenu.classList.contains('hidden');

            // 同步 ARIA 状态，供屏幕阅读器与辅助技术识别
            this.setAttribute('aria-expanded', String(open));
            this.setAttribute('aria-label', open ? '收起导航菜单' : '展开导航菜单');

            // 切换图标
            if (mobileMenu.classList.contains('hidden')) {
                menuToggle.innerHTML = '<i class="fa fa-bars text-2xl" aria-hidden="true"></i>';
                document.body.classList.remove('overflow-hidden');
            } else {
                menuToggle.innerHTML = '<i class="fa fa-times text-2xl" aria-hidden="true"></i>';
                document.body.classList.add('overflow-hidden');
            }
        });
    }
    
    // 滚动时元素动画
    function animateOnScroll() {
        const elements = document.querySelectorAll('.animate-on-scroll');
        
        elements.forEach(element => {
            const elementPosition = element.getBoundingClientRect().top;
            const screenPosition = window.innerHeight / 1.3;
            
            if (elementPosition < screenPosition) {
                element.classList.add('fade-in');
            }
        });
    }
    
    // 图片懒加载
    function lazyLoadImages() {
        const images = document.querySelectorAll('img[data-src]');
        
        images.forEach(img => {
            if (img.getBoundingClientRect().top < window.innerHeight + 100) {
                img.src = img.getAttribute('data-src');
                img.removeAttribute('data-src');
                img.classList.add('img-zoom');
            }
        });
    }
    
    // 初始化动画元素
    document.querySelectorAll('section > div > div > div').forEach((el, index) => {
        el.classList.add('animate-on-scroll', `fade-in-delay-${index % 5 + 1}`);
    });
    
    // 初始化图片懒加载
    lazyLoadImages();
    window.addEventListener('scroll', lazyLoadImages);
    
    // 初始化数字计数动画
    initCounterAnimation();
    
    // 添加鼠标跟随效果
    //addMouseFollower();
    
    // 数字计数动画
    function initCounterAnimation() {
        const counters = document.querySelectorAll('.count-up');
        const duration = 1200;

        counters.forEach(counter => {
            const originalText = counter.innerText;
            const target = +originalText.replace(/\D/g, '');
            if (!target) return;

            // 原实现用 const count = 0 且永不递增，导致 value 恒定、
            // value < target 永远成立，setTimeout 以 1ms 间隔无限循环。
            // 改为基于时间戳推进，保证必然终止于 target。
            let startTime = null;

            function updateCount(timestamp) {
                if (startTime === null) startTime = timestamp;
                const progress = Math.min((timestamp - startTime) / duration, 1);
                const value = Math.round(target * progress);

                counter.innerText = originalText.replace(/\d+/, value);

                if (progress < 1) {
                    requestAnimationFrame(updateCount);
                } else {
                    counter.innerText = originalText;
                }
            }

            // 监听元素进入视口
            const observer = new IntersectionObserver((entries) => {
                if (entries[0].isIntersecting) {
                    requestAnimationFrame(updateCount);
                    observer.disconnect();
                }
            });

            observer.observe(counter);
        });
    }
    
    // 鼠标跟随效果
    function addMouseFollower() {
        // 只在非移动设备上添加
        if (window.innerWidth > 768) {
            const follower = document.createElement('div');
            follower.className = 'hidden md:block fixed w-32 h-32 rounded-full bg-primary/5 pointer-events-none z-50 transition-transform duration-150 ease-out transform -translate-x-1/2 -translate-y-1/2';
            document.body.appendChild(follower);
            
            document.addEventListener('mousemove', (e) => {
                follower.style.left = `${e.clientX}px`;
                follower.style.top = `${e.clientY}px`;
            });
            
            // 按钮悬停时放大跟随器
            const buttons = document.querySelectorAll('button, a');
            buttons.forEach(button => {
                button.addEventListener('mouseenter', () => {
                    follower.classList.add('w-48', 'h-48', 'bg-primary/10');
                });
                
                button.addEventListener('mouseleave', () => {
                    follower.classList.remove('w-48', 'h-48', 'bg-primary/10');
                });
            });
        }
    }
    
    // 深色模式切换
    const darkModeToggle = document.createElement('button');
    darkModeToggle.className = 'fixed bottom-8 left-8 bg-white hover:bg-gray-100 text-dark w-12 h-12 rounded-full flex items-center justify-center shadow-lg transition-all z-50 border border-gray-200';
    darkModeToggle.innerHTML = '<i class="fa fa-moon-o"></i>';
    darkModeToggle.setAttribute('title', '切换深色模式');
    document.body.appendChild(darkModeToggle);
    
    darkModeToggle.addEventListener('click', () => {
        document.body.classList.toggle('dark-mode');
        
        if (document.body.classList.contains('dark-mode')) {
            darkModeToggle.innerHTML = '<i class="fa fa-sun-o"></i>';
            document.body.style.backgroundColor = '#1D2129';
            document.body.style.color = '#F2F3F5';
        } else {
            darkModeToggle.innerHTML = '<i class="fa fa-moon-o"></i>';
            document.body.style.backgroundColor = 'white';
            document.body.style.color = '#1D2129';
        }
    });

    // FAQ 手风琴已改为文件顶部独立注册，此处不再重复调用（重复绑定会导致点击后立刻回弹）
});

function initFaqAccordion() {
    // 只绑定尚未绑定的触发器，避免重复注册导致点击后立即回弹
    const triggers = document.querySelectorAll('.faq-trigger:not([data-faq-bound])');
    if (!triggers.length) return;

    triggers.forEach(function (trigger) { trigger.dataset.faqBound = '1'; });

    function closeCard(card) {
        card.classList.remove('is-open');
        const t = card.querySelector('.faq-trigger');
        if (t) t.setAttribute('aria-expanded', 'false');
    }

    triggers.forEach(function (trigger, index) {
        trigger.addEventListener('click', function () {
            const card = this.closest('.faq-card');
            if (!card) return;
            const isOpen = card.classList.contains('is-open');

            document.querySelectorAll('.faq-card.is-open').forEach(function (openCard) {
                if (openCard !== card) closeCard(openCard);
            });

            card.classList.toggle('is-open', !isOpen);
            this.setAttribute('aria-expanded', String(!isOpen));
        });

        trigger.addEventListener('keydown', function (e) {
            if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
            e.preventDefault();
            const next = e.key === 'ArrowDown' ? triggers[index + 1] : triggers[index - 1];
            if (next) next.focus();
        });
    });
}