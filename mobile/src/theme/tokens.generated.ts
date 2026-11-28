// Generated from docs/DESIGN.md by scripts/generate-tokens.js. Do not edit: run `npm run tokens`.

export const colors = {
  "light": {
    "primary": "#111827",
    "onPrimary": "#FFFFFF",
    "primaryContainer": "#EEF0F3",
    "onPrimaryContainer": "#111827",
    "accent": "#D7F25A",
    "onAccent": "#111827",
    "accentContainer": "#F1FAC8",
    "onAccentContainer": "#3A4705",
    "surface": "#F3F4F6",
    "surfaceContainerLowest": "#FFFFFF",
    "surfaceContainer": "#ECEEF1",
    "surfaceContainerHigh": "#E4E7EB",
    "onSurface": "#111827",
    "onSurfaceVariant": "#4B5563",
    "outline": "#6B7280",
    "outlineVariant": "#E2E5E9",
    "error": "#B42318",
    "onError": "#FFFFFF",
    "errorContainer": "#FEE4E2",
    "onErrorContainer": "#7A271A",
    "moneyFigure": "#111827",
    "success": "#067647",
    "warning": "#B54708",
    "overBudget": "#B42318",
    "navBar": "#FFFFFF",
    "onNav": "#4B5563",
    "navActive": "#111827",
    "onNavActive": "#D7F25A",
    "aiFab": "#111827",
    "onAiFab": "#D7F25A",
    "aiTag": "#D7F25A",
    "onAiTag": "#111827",
    "glass": "rgba(255,255,255,0.80)",
    "onGlass": "#111827",
    "glassInk": "rgba(17,24,39,0.70)",
    "onGlassInk": "#FFFFFF",
    "heroScrim": "rgba(17,24,39,0.72)",
    "scrim": "rgba(17,24,39,0.48)",
    "photoPlaceholder": "#E4E7EB",
    "onPhotoPlaceholder": "#4B5563",
    "map": "#ECEEE8",
    "mapWater": "#CFE0EE",
    "mapPark": "#DCE8D2",
    "mapRoute": "#111827",
    "mapRouteCasing": "#FFFFFF",
    "mapPin": "#FFFFFF",
    "onMapPin": "#111827",
    "chartStay": "#2F62D6",
    "chartFood": "#E06A2C",
    "chartActivities": "#1897B5",
    "chartTransport": "#E0A100",
    "chartFlights": "#12A27A",
    "dayLine1": "#2454B3",
    "dayLine2": "#EF5D0D",
    "dayLine3": "#0FA757",
    "dayLine4": "#C2306A",
    "dayLine5": "#A98904",
    "dayLine6": "#068FA7",
    "dayLine7": "#596103"
  },
  "dark": {
    "primary": "#D7F25A",
    "onPrimary": "#111827",
    "primaryContainer": "#252C37",
    "onPrimaryContainer": "#F3F4F6",
    "accent": "#D7F25A",
    "onAccent": "#111827",
    "accentContainer": "#2C360A",
    "onAccentContainer": "#E3F59A",
    "surface": "#0B0E14",
    "surfaceContainerLowest": "#151A23",
    "surfaceContainer": "#1C222C",
    "surfaceContainerHigh": "#252C37",
    "onSurface": "#F3F4F6",
    "onSurfaceVariant": "#A6ADBB",
    "outline": "#7C8494",
    "outlineVariant": "#2A313C",
    "error": "#FDA29B",
    "onError": "#55160C",
    "errorContainer": "#55160C",
    "onErrorContainer": "#FEE4E2",
    "moneyFigure": "#F3F4F6",
    "success": "#47CD89",
    "warning": "#FDB022",
    "overBudget": "#FDA29B",
    "navBar": "rgba(28,34,44,0.94)",
    "onNav": "#A6ADBB",
    "navActive": "#D7F25A",
    "onNavActive": "#111827",
    "aiFab": "#D7F25A",
    "onAiFab": "#111827",
    "aiTag": "#D7F25A",
    "onAiTag": "#111827",
    "glass": "rgba(21,26,35,0.72)",
    "onGlass": "#F3F4F6",
    "glassInk": "rgba(11,15,23,0.66)",
    "onGlassInk": "#FFFFFF",
    "heroScrim": "rgba(5,7,12,0.78)",
    "scrim": "rgba(5,7,12,0.55)",
    "photoPlaceholder": "#252C37",
    "onPhotoPlaceholder": "#A6ADBB",
    "map": "#161B24",
    "mapWater": "#14283A",
    "mapPark": "#17261B",
    "mapRoute": "#D7F25A",
    "mapRouteCasing": "#0B0F17",
    "mapPin": "#151A23",
    "onMapPin": "#F3F4F6",
    "chartStay": "#3F78E0",
    "chartFood": "#D4652B",
    "chartActivities": "#1E9CBA",
    "chartTransport": "#B8820A",
    "chartFlights": "#189E73",
    "dayLine1": "#3E6DC8",
    "dayLine2": "#EF5D0D",
    "dayLine3": "#0FA757",
    "dayLine4": "#C2306A",
    "dayLine5": "#AD9002",
    "dayLine6": "#0CA3BE",
    "dayLine7": "#66700B"
  }
} as const;

export const typography = {
  "displayLarge": {
    "fontFamily": "Manrope",
    "fontSize": 40,
    "lineHeight": 44,
    "letterSpacing": -1.2,
    "fontVariationSettings": {
      "wght": 800
    }
  },
  "displayMedium": {
    "fontFamily": "Manrope",
    "fontSize": 34,
    "lineHeight": 40,
    "letterSpacing": -0.85,
    "fontVariationSettings": {
      "wght": 800
    },
    "fontVariant": [
      "tabular-nums"
    ]
  },
  "displaySmall": {
    "fontFamily": "Manrope",
    "fontSize": 28,
    "lineHeight": 34,
    "letterSpacing": -0.56,
    "fontVariationSettings": {
      "wght": 800
    }
  },
  "headlineSmall": {
    "fontFamily": "Manrope",
    "fontSize": 22,
    "lineHeight": 28,
    "letterSpacing": -0.33,
    "fontVariationSettings": {
      "wght": 800
    }
  },
  "titleLarge": {
    "fontFamily": "Manrope",
    "fontSize": 19,
    "lineHeight": 24,
    "letterSpacing": -0.19,
    "fontVariationSettings": {
      "wght": 750
    }
  },
  "titleMedium": {
    "fontFamily": "Manrope",
    "fontSize": 16,
    "lineHeight": 22,
    "letterSpacing": -0.08,
    "fontVariationSettings": {
      "wght": 700
    }
  },
  "titleSmall": {
    "fontFamily": "Manrope",
    "fontSize": 14,
    "lineHeight": 20,
    "letterSpacing": 0,
    "fontVariationSettings": {
      "wght": 700
    }
  },
  "bodyLarge": {
    "fontFamily": "Manrope",
    "fontSize": 16,
    "lineHeight": 24,
    "letterSpacing": 0,
    "fontVariationSettings": {
      "wght": 500
    }
  },
  "bodyMedium": {
    "fontFamily": "Manrope",
    "fontSize": 14,
    "lineHeight": 20,
    "letterSpacing": 0,
    "fontVariationSettings": {
      "wght": 500
    }
  },
  "bodySmall": {
    "fontFamily": "Manrope",
    "fontSize": 12,
    "lineHeight": 16,
    "letterSpacing": 0.06,
    "fontVariationSettings": {
      "wght": 500
    }
  },
  "labelLarge": {
    "fontFamily": "Manrope",
    "fontSize": 14,
    "lineHeight": 20,
    "letterSpacing": 0.07,
    "fontVariationSettings": {
      "wght": 700
    }
  },
  "labelMedium": {
    "fontFamily": "Manrope",
    "fontSize": 12,
    "lineHeight": 16,
    "letterSpacing": 0.12,
    "fontVariationSettings": {
      "wght": 700
    }
  },
  "labelSmall": {
    "fontFamily": "Manrope",
    "fontSize": 11,
    "lineHeight": 14,
    "letterSpacing": 0.16,
    "fontVariationSettings": {
      "wght": 700
    },
    "fontVariant": [
      "tabular-nums"
    ]
  }
} as const;

export const rounded = {
  "xs": 4,
  "sm": 8,
  "md": 14,
  "card": 24,
  "photo": 28,
  "sheet": 32,
  "pill": 999
} as const;

export const spacing = {
  "1": 4,
  "2": 8,
  "3": 12,
  "4": 16,
  "5": 20,
  "6": 24,
  "8": 32,
  "10": 40,
  "gutter": 20,
  "cardPadding": 16,
  "rowGap": 12,
  "sheetOverlap": 32,
  "navClearance": 112
} as const;
