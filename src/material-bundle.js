/**
 * Official @material/web@2.5.0 Web Components Registration
 * Only imports the exact official components required by the application
 * per @material/web production best practices.
 */

// Official M3 Typography Scale stylesheet
import { styles as typescaleStyles } from '@material/web/typography/md-typescale-styles.js';

// Official M3 Cards (labs/card)
import '@material/web/labs/card/elevated-card.js';
import '@material/web/labs/card/outlined-card.js';
import '@material/web/labs/card/filled-card.js';

// Official M3 Buttons & Icon Buttons
import '@material/web/button/filled-tonal-button.js';
import '@material/web/button/outlined-button.js';
import '@material/web/button/text-button.js';
import '@material/web/iconbutton/icon-button.js';
import '@material/web/iconbutton/filled-tonal-icon-button.js';

// Official M3 Chips
import '@material/web/chips/chip-set.js';
import '@material/web/chips/filter-chip.js';
import '@material/web/chips/assist-chip.js';

// Official M3 Sliders & Switches
import '@material/web/slider/slider.js';
import '@material/web/switch/switch.js';

// Official M3 Tabs
import '@material/web/tabs/tabs.js';
import '@material/web/tabs/primary-tab.js';

// Official M3 Dialog, Menu, Divider, Icon, Elevation, Ripple
import '@material/web/dialog/dialog.js';
import '@material/web/menu/menu.js';
import '@material/web/menu/menu-item.js';
import '@material/web/divider/divider.js';
import '@material/web/icon/icon.js';
import '@material/web/elevation/elevation.js';
import '@material/web/ripple/ripple.js';

export function registerMaterialTypography() {
  if (typescaleStyles?.styleSheet && !document.adoptedStyleSheets.includes(typescaleStyles.styleSheet)) {
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, typescaleStyles.styleSheet];
  }
}
