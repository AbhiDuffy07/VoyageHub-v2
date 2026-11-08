// Generated from docs/DESIGN.md by scripts/generate-tokens.js. Do not edit: run `npm run tokens`.

export const colors = {
  "light": {
    "primary": "#4B33C7",
    "onPrimary": "#FFFFFF",
    "primaryContainer": "#E6E1FF",
    "onPrimaryContainer": "#2A1690",
    "surface": "#F3F3EF",
    "surfaceContainerLowest": "#FFFFFF",
    "surfaceContainer": "#ECECE7",
    "surfaceContainerHigh": "#E4E4DE",
    "onSurface": "#161A26",
    "onSurfaceVariant": "#545968",
    "outline": "#7D8291",
    "outlineVariant": "#D6D7D0",
    "error": "#B8182F",
    "onError": "#FFFFFF",
    "errorContainer": "#FFE1E4",
    "onErrorContainer": "#7A0A1C",
    "moneyFigure": "#3D27B0",
    "headerBand": "#1A2140",
    "onHeaderBand": "#FFFFFF",
    "onHeaderBandVariant": "#B9BFD9",
    "success": "#1B7347",
    "warning": "#8F5B00",
    "overBudget": "#B8182F",
    "heroScrim": "rgba(10,12,24,0.70)",
    "scrim": "rgba(10,12,24,0.58)",
    "photoPlaceholder": "#C9CAC4",
    "onPhotoPlaceholder": "#4A4D55",
    "map": "#E2E3DD",
    "mapRouteCasing": "#FFFFFF",
    "mapPin": "#FFFFFF",
    "onMapPin": "#161A26",
    "chartStay": "#2F62D6",
    "chartFood": "#E06A2C",
    "chartActivities": "#1897B5",
    "chartTransport": "#E0A100",
    "chartFlights": "#12A27A",
    "dayLine1": "#2454B3",
    "dayLine2": "#EF5D0D",
    "dayLine3": "#0FA757",
    "dayLine4": "#972767",
    "dayLine5": "#A98904",
    "dayLine6": "#068FA7",
    "dayLine7": "#596103"
  },
  "dark": {
    "primary": "#B9ACFF",
    "onPrimary": "#23137A",
    "primaryContainer": "#362690",
    "onPrimaryContainer": "#E6E1FF",
    "surface": "#0E1120",
    "surfaceContainerLowest": "#171B2B",
    "surfaceContainer": "#1E2233",
    "surfaceContainerHigh": "#262B3D",
    "onSurface": "#ECEDF3",
    "onSurfaceVariant": "#A7ABBC",
    "outline": "#7A7F91",
    "outlineVariant": "#2F3447",
    "error": "#FF8B9A",
    "onError": "#4A0410",
    "errorContainer": "#5C1020",
    "onErrorContainer": "#FFD9DE",
    "moneyFigure": "#C9BEFF",
    "headerBand": "#25305C",
    "onHeaderBand": "#FFFFFF",
    "onHeaderBandVariant": "#C3C9E3",
    "success": "#6CD39C",
    "warning": "#F2B54A",
    "overBudget": "#FF8B9A",
    "heroScrim": "rgba(6,8,16,0.72)",
    "scrim": "rgba(6,8,16,0.62)",
    "photoPlaceholder": "#3A3D47",
    "onPhotoPlaceholder": "#B4B7C2",
    "map": "#22263A",
    "mapRouteCasing": "#171B2B",
    "mapPin": "#171B2B",
    "onMapPin": "#ECEDF3",
    "chartStay": "#3F78E0",
    "chartFood": "#D4652B",
    "chartActivities": "#1E9CBA",
    "chartTransport": "#B8820A",
    "chartFlights": "#189E73",
    "dayLine1": "#3E6DC8",
    "dayLine2": "#EF5D0D",
    "dayLine3": "#0FA757",
    "dayLine4": "#AF467E",
    "dayLine5": "#AD9002",
    "dayLine6": "#0CA3BE",
    "dayLine7": "#66700B"
  }
} as const;

export const typography = {
  "displayMedium": {
    "fontFamily": "Archivo",
    "fontSize": 44,
    "lineHeight": 48,
    "letterSpacing": -0.88,
    "fontVariationSettings": {
      "wght": 750
    },
    "fontVariant": [
      "tabular-nums"
    ]
  },
  "displaySmall": {
    "fontFamily": "Archivo",
    "fontSize": 34,
    "lineHeight": 40,
    "letterSpacing": -0.34,
    "fontVariationSettings": {
      "wght": 650
    }
  },
  "headlineSmall": {
    "fontFamily": "Archivo",
    "fontSize": 22,
    "lineHeight": 28,
    "letterSpacing": -0.11,
    "fontVariationSettings": {
      "wght": 700
    }
  },
  "titleLarge": {
    "fontFamily": "Archivo",
    "fontSize": 20,
    "lineHeight": 26,
    "letterSpacing": 0,
    "fontVariationSettings": {
      "wght": 600
    }
  },
  "titleMedium": {
    "fontFamily": "Archivo",
    "fontSize": 16,
    "lineHeight": 22,
    "letterSpacing": 0,
    "fontVariationSettings": {
      "wght": 600
    }
  },
  "titleSmall": {
    "fontFamily": "Archivo",
    "fontSize": 14,
    "lineHeight": 20,
    "letterSpacing": 0,
    "fontVariationSettings": {
      "wght": 600
    }
  },
  "bodyLarge": {
    "fontFamily": "Archivo",
    "fontSize": 16,
    "lineHeight": 24,
    "letterSpacing": 0,
    "fontVariationSettings": {
      "wght": 400
    }
  },
  "bodyMedium": {
    "fontFamily": "Archivo",
    "fontSize": 14,
    "lineHeight": 20,
    "letterSpacing": 0,
    "fontVariationSettings": {
      "wght": 400
    }
  },
  "bodySmall": {
    "fontFamily": "Archivo",
    "fontSize": 12,
    "lineHeight": 16,
    "letterSpacing": 0.06,
    "fontVariationSettings": {
      "wght": 400
    }
  },
  "labelLarge": {
    "fontFamily": "Archivo",
    "fontSize": 14,
    "lineHeight": 20,
    "letterSpacing": 0.14,
    "fontVariationSettings": {
      "wght": 600
    }
  },
  "labelMedium": {
    "fontFamily": "Archivo",
    "fontSize": 12,
    "lineHeight": 16,
    "letterSpacing": 0.24,
    "fontVariationSettings": {
      "wght": 600
    }
  },
  "labelSmallCaps": {
    "fontFamily": "Archivo",
    "fontSize": 12,
    "lineHeight": 16,
    "letterSpacing": 0.84,
    "fontVariationSettings": {
      "wght": 650,
      "wdth": 90
    }
  },
  "storyHeading": {
    "fontFamily": "SourceSerif4",
    "fontSize": 22,
    "lineHeight": 28,
    "letterSpacing": -0.11,
    "fontVariationSettings": {
      "wght": 600
    }
  }
} as const;

export const rounded = {
  "xs": 2,
  "sm": 6,
  "md": 12,
  "ticket": 10,
  "card": 20,
  "sheet": 28,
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
  "gutter": 16,
  "cardPadding": 16,
  "rowGap": 12,
  "fabClearance": 72
} as const;
