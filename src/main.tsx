import React, { useMemo } from 'react';
import ReactDOM from 'react-dom/client';
import { ThemeProvider, createTheme, CssBaseline } from '@mui/material';
import App from './App';
import { useColorMode, type ColorMode } from './colorMode';
import { mainColors, retint, useBrand, type BrandColors } from './brand';
import './styles.css';
import './designs.css';
// Dark values match the derived tokens in styles.css (light surfaces -> dark, text -> light).
const palettes = {
  light: {
    background: { default: '#f6f8fa', paper: '#ffffff' },
    text: { primary: '#1e2134', secondary: '#696c7b' },
  },
  dark: {
    background: { default: '#11131b', paper: '#1a1c27' },
    text: { primary: '#d8d9e1', secondary: '#9d9ea6' },
  },
};
function makeTheme(mode: ColorMode, brand: BrandColors) {
  const { primary, accent } = mainColors(brand, mode === 'dark');
  const { background, text } = palettes[mode];
  const tint = (color: string) =>
    brand.primary ? retint(color, primary) : color;
  return createTheme({
    palette: {
      mode,
      primary: { main: primary },
      secondary: { main: accent },
      background: { default: tint(background.default), paper: tint(background.paper) },
      text: { primary: tint(text.primary), secondary: tint(text.secondary) },
    },
    typography: {
      fontFamily: '"Segoe UI", sans-serif',
      button: { textTransform: 'none', fontWeight: 600 },
    },
    shape: { borderRadius: 12 },
    components: {
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: { root: { padding: '10px 19px' } },
      },
      MuiTextField: { defaultProps: { size: 'small', fullWidth: true } },
      MuiPaper: { styleOverrides: { root: { backgroundImage: 'none' } } },
    },
  });
}
function Root() {
  const mode = useColorMode();
  const brand = useBrand();
  const theme = useMemo(() => makeTheme(mode, brand), [mode, brand]);
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <App />
    </ThemeProvider>
  );
}
ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>,
);
if ('serviceWorker' in navigator)
  window.addEventListener('load', () =>
    navigator.serviceWorker.register('/sw.js').catch(() => {}),
  );
