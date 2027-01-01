'use client'

import { createGlobalStyle } from 'styled-components'
import { colors, fonts } from '@/lib/responsive'

export const GlobalStyle = createGlobalStyle`
  * {
    margin: 0;
    padding: 0;
    box-sizing: border-box;
  }

  *,
  *::before,
  *::after {
    outline: none !important;
  }

  html,
  body {
    min-height: 100dvh;
    overscroll-behavior: none;
  }

  body {
    background: ${colors.background};
    color: ${colors.foreground};
    font-family: ${fonts.sans};
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
  }

  a {
    color: inherit;
    text-decoration: none;
  }

  button {
    font-family: inherit;
  }

  .page-scroll-edge {
    position: fixed;
    inset: 0;
    z-index: 15;
    pointer-events: none;
    transition: opacity 0.25s ease-out;
  }

  @media (prefers-reduced-motion: reduce) {
    .page-scroll-edge {
      transition: none;
    }
  }
`
