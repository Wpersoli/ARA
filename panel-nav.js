// Responsive panel navigation.
const panelSidebar = document.querySelector('.sidebar');
const panelMenu = panelSidebar.querySelector('.nav');
const panelMenuButton = document.createElement('button');
panelMenuButton.type = 'button';
panelMenuButton.className = 'panel-menu-toggle';
panelMenuButton.textContent = 'Menu ☰';
panelMenuButton.setAttribute('aria-expanded', 'false');
panelSidebar.insertBefore(panelMenuButton, panelMenu);
function setPanelMenuOpen(open) {
  panelSidebar.classList.toggle('menu-open', open);
  panelMenuButton.setAttribute('aria-expanded', String(open));
}
panelMenuButton.addEventListener('click', () => setPanelMenuOpen(!panelSidebar.classList.contains('menu-open')));
panelMenu.addEventListener('click', event => { if (event.target.closest('a')) setPanelMenuOpen(false); });
document.addEventListener('keydown', event => { if (event.key === 'Escape') setPanelMenuOpen(false); });
document.addEventListener('pointerdown', event => { if (!panelSidebar.contains(event.target)) setPanelMenuOpen(false); });