/* @ds-bundle: {"format":3,"namespace":"NotionDesignSystem_92c28f","components":[{"name":"Button","sourcePath":"components/buttons/Button.jsx"},{"name":"IconButton","sourcePath":"components/buttons/IconButton.jsx"},{"name":"Avatar","sourcePath":"components/data-display/Avatar.jsx"},{"name":"Badge","sourcePath":"components/data-display/Badge.jsx"},{"name":"Toast","sourcePath":"components/feedback/Toast.jsx"},{"name":"Input","sourcePath":"components/forms/Input.jsx"},{"name":"Card","sourcePath":"components/surfaces/Card.jsx"},{"name":"PricingPlanCard","sourcePath":"components/surfaces/PricingPlanCard.jsx"}],"sourceHashes":{"components/buttons/Button.jsx":"8d4a53219500","components/buttons/IconButton.jsx":"7001f099f0c1","components/data-display/Avatar.jsx":"dd39e50f915d","components/data-display/Badge.jsx":"bf8b30e5fc91","components/feedback/Toast.jsx":"6f620687ac0b","components/forms/Input.jsx":"e84fa86537fb","components/surfaces/Card.jsx":"afbd928e342f","components/surfaces/PricingPlanCard.jsx":"908cb0f166c2","ui_kits/marketing/HomeScreen.jsx":"7421d1988cbb","ui_kits/marketing/NavBar.jsx":"37a39f4affca","ui_kits/marketing/PricingScreen.jsx":"d5d1c2a1268b"},"inlinedExternals":[],"unexposedExports":[]} */

(() => {

const __ds_ns = (window.NotionDesignSystem_92c28f = window.NotionDesignSystem_92c28f || {});

const __ds_scope = {};

(__ds_ns.__errors = __ds_ns.__errors || []);

// components/buttons/Button.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
/**
 * Button — Notion's button family.
 * variant: "primary" | "secondary" | "utility"
 *   - primary:   the single blue action; fully pill-shaped.
 *   - secondary: white pill with soft Level-1 shadow.
 *   - utility:   tight 8px white button with hairline border (nav / plan-select).
 */
function Button({
  variant = "primary",
  type = "button",
  disabled = false,
  fullWidth = false,
  leadingIcon = null,
  trailingIcon = null,
  onClick,
  children,
  style = {},
  ...rest
}) {
  const base = {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "var(--space-xs)",
    fontFamily: "var(--font-sans)",
    fontSize: "var(--button-size)",
    fontWeight: "var(--button-weight)",
    lineHeight: "var(--button-line)",
    letterSpacing: "var(--button-tracking)",
    cursor: disabled ? "default" : "pointer",
    border: "1px solid transparent",
    width: fullWidth ? "100%" : "auto",
    transition: "transform 120ms ease, background 120ms ease, box-shadow 120ms ease",
    whiteSpace: "nowrap",
    userSelect: "none",
    opacity: disabled ? 0.5 : 1,
    WebkitTapHighlightColor: "transparent"
  };
  const variants = {
    primary: {
      background: "var(--color-primary)",
      color: "var(--color-on-primary)",
      borderRadius: "var(--radius-full)",
      padding: "10px 20px"
    },
    secondary: {
      background: "var(--color-surface)",
      color: "var(--color-ink-95)",
      borderRadius: "var(--radius-full)",
      padding: "10px 20px",
      boxShadow: "var(--shadow-1)"
    },
    utility: {
      background: "var(--color-surface)",
      color: "var(--color-ink-95)",
      borderRadius: "var(--radius-md)",
      padding: "8px 14px",
      borderColor: "var(--color-hairline)",
      fontSize: "var(--body-sm-size)"
    }
  };
  const handleDown = e => {
    if (disabled) return;
    e.currentTarget.style.transform = "scale(0.96)";
    if (variant === "primary") e.currentTarget.style.background = "var(--color-primary-active)";
  };
  const handleUp = e => {
    if (disabled) return;
    e.currentTarget.style.transform = "scale(1)";
    if (variant === "primary") e.currentTarget.style.background = "var(--color-primary)";
  };
  return /*#__PURE__*/React.createElement("button", _extends({
    type: type,
    disabled: disabled,
    onClick: onClick,
    onMouseDown: handleDown,
    onMouseUp: handleUp,
    onMouseLeave: handleUp,
    style: {
      ...base,
      ...variants[variant],
      ...style
    }
  }, rest), leadingIcon, children, trailingIcon);
}
Object.assign(__ds_scope, { Button });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/buttons/Button.jsx", error: String((e && e.message) || e) }); }

// components/buttons/IconButton.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
/**
 * IconButton — circular media / utility control.
 * Translucent fill, circular pill shape, scale(0.9) press transform.
 * Pass an SVG/glyph as children. tone: "dark" (on light) | "light" (on dark hero).
 */
function IconButton({
  tone = "dark",
  size = 40,
  disabled = false,
  ariaLabel,
  onClick,
  children,
  style = {},
  ...rest
}) {
  const tones = {
    dark: {
      background: "var(--color-overlay-soft)",
      color: "var(--color-ink-95)"
    },
    light: {
      background: "rgba(255,255,255,0.14)",
      color: "var(--color-on-primary)"
    }
  };
  return /*#__PURE__*/React.createElement("button", _extends({
    type: "button",
    "aria-label": ariaLabel,
    disabled: disabled,
    onClick: onClick,
    onMouseDown: e => !disabled && (e.currentTarget.style.transform = "scale(0.9)"),
    onMouseUp: e => e.currentTarget.style.transform = "scale(1)",
    onMouseLeave: e => e.currentTarget.style.transform = "scale(1)",
    style: {
      width: size,
      height: size,
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      borderRadius: "var(--radius-full)",
      border: "none",
      cursor: disabled ? "default" : "pointer",
      opacity: disabled ? 0.5 : 1,
      transition: "transform 120ms ease, background 120ms ease",
      WebkitTapHighlightColor: "transparent",
      ...tones[tone],
      ...style
    }
  }, rest), children);
}
Object.assign(__ds_scope, { IconButton });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/buttons/IconButton.jsx", error: String((e && e.message) || e) }); }

// components/data-display/Avatar.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
/**
 * Avatar — circular user/app sticker. Pass src for an image, else initials.
 * size in px; sticker app-icons use a coloured background.
 */
function Avatar({
  src = null,
  name = "",
  size = 40,
  background = "var(--color-canvas-soft)",
  color = "var(--color-ink-secondary)",
  style = {},
  ...rest
}) {
  const initials = name.split(/\s+/).map(p => p[0]).filter(Boolean).slice(0, 2).join("").toUpperCase();
  return /*#__PURE__*/React.createElement("div", _extends({
    style: {
      width: size,
      height: size,
      borderRadius: "var(--radius-full)",
      background: src ? "transparent" : background,
      color,
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      fontFamily: "var(--font-sans)",
      fontWeight: 600,
      fontSize: size * 0.4,
      overflow: "hidden",
      flex: "none",
      border: "1px solid var(--color-hairline)",
      ...style
    }
  }, rest), src ? /*#__PURE__*/React.createElement("img", {
    src: src,
    alt: name,
    style: {
      width: "100%",
      height: "100%",
      objectFit: "cover"
    }
  }) : initials);
}
Object.assign(__ds_scope, { Avatar });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/data-display/Avatar.jsx", error: String((e && e.message) || e) }); }

// components/data-display/Badge.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
/**
 * Badge — eyebrow / category pill.
 * White surface, blue text by default, fully pill-shaped.
 * tone: "primary" (blue) | "neutral" (muted) — or pass a sticker colour via `dotColor`
 * to render a leading category dot.
 */
function Badge({
  tone = "primary",
  dotColor = null,
  children,
  style = {},
  ...rest
}) {
  const tones = {
    primary: {
      color: "var(--color-primary)"
    },
    neutral: {
      color: "var(--color-ink-muted)"
    }
  };
  return /*#__PURE__*/React.createElement("span", _extends({
    style: {
      display: "inline-flex",
      alignItems: "center",
      gap: 6,
      background: "var(--color-surface)",
      border: "1px solid var(--color-hairline)",
      borderRadius: "var(--radius-full)",
      padding: "4px 10px",
      fontFamily: "var(--font-sans)",
      fontSize: "var(--eyebrow-size)",
      fontWeight: "var(--eyebrow-weight)",
      letterSpacing: "var(--eyebrow-tracking)",
      textTransform: "uppercase",
      ...tones[tone],
      ...style
    }
  }, rest), dotColor && /*#__PURE__*/React.createElement("span", {
    style: {
      width: 8,
      height: 8,
      borderRadius: "var(--radius-full)",
      background: dotColor,
      flex: "none"
    }
  }), children);
}
Object.assign(__ds_scope, { Badge });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/data-display/Badge.jsx", error: String((e && e.message) || e) }); }

// components/feedback/Toast.jsx
try { (() => {
/**
 * Toast — feature-card shape + medium shadow notification.
 * tone uses a sticker-palette dot (status carried by sticker colour, not a semantic ramp).
 */
function Toast({
  title,
  message = null,
  tone = "info",
  onDismiss = null,
  style = {}
}) {
  const dots = {
    info: "var(--color-primary)",
    success: "var(--color-accent-green)",
    warning: "var(--color-accent-orange)",
    neutral: "var(--color-ink-faint)"
  };
  return /*#__PURE__*/React.createElement("div", {
    role: "status",
    style: {
      display: "flex",
      alignItems: "flex-start",
      gap: "var(--space-sm)",
      background: "var(--color-surface)",
      border: "1px solid var(--color-hairline)",
      borderRadius: "var(--radius-lg)",
      boxShadow: "var(--shadow-2)",
      padding: "var(--space-md)",
      minWidth: 280,
      maxWidth: 380,
      fontFamily: "var(--font-sans)",
      ...style
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      width: 10,
      height: 10,
      borderRadius: "var(--radius-full)",
      background: dots[tone],
      flex: "none",
      marginTop: 5
    }
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      flex: 1,
      display: "flex",
      flexDirection: "column",
      gap: 2
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: "var(--body-sm-size)",
      fontWeight: 600,
      color: "var(--color-ink-95)"
    }
  }, title), message && /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: "var(--caption-size)",
      color: "var(--color-ink-muted)",
      lineHeight: 1.43
    }
  }, message)), onDismiss && /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: onDismiss,
    "aria-label": "Dismiss",
    style: {
      background: "none",
      border: "none",
      cursor: "pointer",
      color: "var(--color-ink-faint)",
      padding: 2,
      lineHeight: 0
    }
  }, /*#__PURE__*/React.createElement("svg", {
    width: "16",
    height: "16",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2",
    strokeLinecap: "round"
  }, /*#__PURE__*/React.createElement("path", {
    d: "M18 6L6 18M6 6l12 12"
  }))));
}
Object.assign(__ds_scope, { Toast });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/feedback/Toast.jsx", error: String((e && e.message) || e) }); }

// components/forms/Input.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
/**
 * Input — text / number field. Deliberately tight 4px corners (never pill).
 * Focus adds the soft Level-1 shadow + blue ring.
 */
function Input({
  type = "text",
  label = null,
  hint = null,
  invalid = false,
  disabled = false,
  style = {},
  id,
  ...rest
}) {
  const [focused, setFocused] = React.useState(false);
  const inputId = id || (label ? `in-${label.replace(/\s+/g, "-").toLowerCase()}` : undefined);
  return /*#__PURE__*/React.createElement("div", {
    style: {
      display: "flex",
      flexDirection: "column",
      gap: 6,
      fontFamily: "var(--font-sans)",
      width: "100%"
    }
  }, label && /*#__PURE__*/React.createElement("label", {
    htmlFor: inputId,
    style: {
      fontSize: "var(--caption-size)",
      fontWeight: 500,
      color: "var(--color-ink-secondary)"
    }
  }, label), /*#__PURE__*/React.createElement("input", _extends({
    id: inputId,
    type: type,
    disabled: disabled,
    onFocus: () => setFocused(true),
    onBlur: () => setFocused(false),
    style: {
      fontFamily: "var(--font-sans)",
      fontSize: "var(--body-sm-size)",
      color: "var(--color-ink-95)",
      background: "var(--color-surface)",
      border: `1px solid ${invalid ? "var(--color-accent-orange)" : focused ? "var(--color-primary)" : "var(--color-input-border)"}`,
      borderRadius: "var(--radius-xs)",
      padding: "8px 10px",
      outline: "none",
      boxShadow: focused ? "var(--shadow-1)" : "none",
      opacity: disabled ? 0.5 : 1,
      transition: "border-color 120ms ease, box-shadow 120ms ease",
      ...style
    }
  }, rest)), hint && /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: "var(--caption-size)",
      color: invalid ? "var(--color-accent-orange)" : "var(--color-ink-muted)"
    }
  }, hint));
}
Object.assign(__ds_scope, { Input });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/forms/Input.jsx", error: String((e && e.message) || e) }); }

// components/surfaces/Card.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
/**
 * Card — the workhorse marketing surface.
 * elevation: "flat" (hairline only) | "soft" (Level-1) | "elevated" (Level-2)
 * accent: optional sticker-palette colour for a colour-blocked header band.
 */
function Card({
  elevation = "flat",
  radius = "lg",
  accent = null,
  accentLabel = null,
  padding = "var(--space-lg)",
  children,
  style = {},
  ...rest
}) {
  const shadows = {
    flat: "none",
    soft: "var(--shadow-1)",
    elevated: "var(--shadow-2)"
  };
  const radii = {
    md: "var(--radius-md)",
    lg: "var(--radius-lg)",
    xl: "var(--radius-xl)"
  };
  return /*#__PURE__*/React.createElement("div", _extends({
    style: {
      background: "var(--color-surface)",
      borderRadius: radii[radius],
      border: elevation === "flat" ? "1px solid var(--color-hairline)" : "1px solid transparent",
      boxShadow: shadows[elevation],
      overflow: "hidden",
      fontFamily: "var(--font-sans)",
      color: "var(--color-ink-95)",
      ...style
    }
  }, rest), accent && /*#__PURE__*/React.createElement("div", {
    style: {
      background: accent,
      height: 96,
      display: "flex",
      alignItems: "flex-end",
      padding: "var(--space-md)",
      color: "var(--color-on-primary)",
      fontSize: "var(--title-size)",
      fontWeight: "var(--title-weight)",
      letterSpacing: "var(--title-tracking)"
    }
  }, accentLabel), /*#__PURE__*/React.createElement("div", {
    style: {
      padding
    }
  }, children));
}
Object.assign(__ds_scope, { Card });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/surfaces/Card.jsx", error: String((e && e.message) || e) }); }

// components/surfaces/PricingPlanCard.jsx
try { (() => {
/**
 * PricingPlanCard — a pricing column with price + feature checklist.
 * featured: tints the surface warm canvas-soft to lift the recommended tier.
 */
function PricingPlanCard({
  name,
  price,
  period = "/ seat / month",
  blurb,
  features = [],
  featured = false,
  cta = "Get started",
  onSelect,
  style = {}
}) {
  return /*#__PURE__*/React.createElement("div", {
    style: {
      background: featured ? "var(--color-canvas-soft)" : "var(--color-surface)",
      border: "1px solid var(--color-hairline)",
      borderRadius: "var(--radius-md)",
      padding: "var(--space-lg)",
      fontFamily: "var(--font-sans)",
      color: "var(--color-ink-95)",
      display: "flex",
      flexDirection: "column",
      gap: "var(--space-md)",
      minWidth: 220,
      ...style
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: "flex",
      flexDirection: "column",
      gap: 6
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: "var(--heading-3-size)",
      fontWeight: 700,
      letterSpacing: "var(--heading-3-tracking)"
    }
  }, name), blurb && /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: "var(--caption-size)",
      color: "var(--color-ink-muted)"
    }
  }, blurb)), /*#__PURE__*/React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "baseline",
      gap: 6
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: price.length > 4 ? "var(--heading-2-size)" : "var(--heading-1-size)",
      fontWeight: 700,
      letterSpacing: "var(--heading-1-tracking)"
    }
  }, price), /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: "var(--caption-size)",
      color: "var(--color-ink-muted)"
    }
  }, period)), /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: onSelect,
    style: {
      background: "var(--color-surface)",
      color: "var(--color-ink-95)",
      border: "1px solid var(--color-hairline)",
      borderRadius: "var(--radius-md)",
      padding: "8px 14px",
      fontFamily: "var(--font-sans)",
      fontSize: "var(--body-sm-size)",
      fontWeight: 500,
      cursor: "pointer"
    }
  }, cta), /*#__PURE__*/React.createElement("div", {
    style: {
      height: 1,
      background: "var(--color-hairline)"
    }
  }), /*#__PURE__*/React.createElement("ul", {
    style: {
      listStyle: "none",
      margin: 0,
      padding: 0,
      display: "flex",
      flexDirection: "column",
      gap: 10
    }
  }, features.map((f, i) => /*#__PURE__*/React.createElement("li", {
    key: i,
    style: {
      display: "flex",
      gap: 10,
      fontSize: "var(--body-sm-size)",
      color: "var(--color-ink-secondary)"
    }
  }, /*#__PURE__*/React.createElement("svg", {
    width: "16",
    height: "16",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "var(--color-accent-green)",
    strokeWidth: "2.5",
    strokeLinecap: "round",
    strokeLinejoin: "round",
    style: {
      flex: "none",
      marginTop: 2
    }
  }, /*#__PURE__*/React.createElement("path", {
    d: "M20 6L9 17l-5-5"
  })), /*#__PURE__*/React.createElement("span", null, f)))));
}
Object.assign(__ds_scope, { PricingPlanCard });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/surfaces/PricingPlanCard.jsx", error: String((e && e.message) || e) }); }

// ui_kits/marketing/HomeScreen.jsx
try { (() => {
/* global React */

function HeroBand({
  onGetFree
}) {
  const {
    Button,
    IconButton
  } = window.NotionDesignSystem_92c28f;
  // glowing sticker constellation positions
  const stars = [{
    c: "var(--color-accent-pink)",
    g: "✦",
    x: "8%",
    y: "22%",
    s: 40,
    r: -12
  }, {
    c: "var(--color-accent-sky)",
    g: "◆",
    x: "20%",
    y: "62%",
    s: 52,
    r: 8
  }, {
    c: "var(--color-accent-purple)",
    g: "★",
    x: "78%",
    y: "20%",
    s: 46,
    r: 14
  }, {
    c: "var(--color-accent-teal)",
    g: "●",
    x: "88%",
    y: "58%",
    s: 38,
    r: 0
  }, {
    c: "var(--color-accent-orange)",
    g: "▲",
    x: "70%",
    y: "72%",
    s: 42,
    r: -8
  }];
  return /*#__PURE__*/React.createElement("section", {
    style: {
      position: "relative",
      background: "var(--color-secondary)",
      color: "#fff",
      padding: "96px var(--space-lg) 104px",
      overflow: "hidden",
      textAlign: "center"
    }
  }, /*#__PURE__*/React.createElement("div", {
    "aria-hidden": true,
    style: {
      position: "absolute",
      inset: 0,
      opacity: 0.9
    }
  }, Array.from({
    length: 60
  }).map((_, i) => /*#__PURE__*/React.createElement("span", {
    key: i,
    style: {
      position: "absolute",
      width: 2,
      height: 2,
      borderRadius: "50%",
      background: "rgba(255,255,255,0.7)",
      left: `${i * 37 % 100}%`,
      top: `${i * 53 % 100}%`,
      opacity: 0.2 + i * 13 % 70 / 100
    }
  })), stars.map((s, i) => /*#__PURE__*/React.createElement(window.Sticker, {
    key: i,
    color: s.c,
    glyph: s.g,
    size: s.s,
    rotate: s.r,
    style: {
      position: "absolute",
      left: s.x,
      top: s.y,
      boxShadow: `0 0 30px ${s.c}`
    }
  }))), /*#__PURE__*/React.createElement("div", {
    style: {
      position: "relative",
      maxWidth: 760,
      margin: "0 auto",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      gap: "var(--space-lg)"
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      display: "inline-flex",
      alignItems: "center",
      gap: 6,
      padding: "4px 12px",
      borderRadius: "var(--radius-full)",
      background: "rgba(255,255,255,0.12)",
      fontSize: "var(--eyebrow-size)",
      fontWeight: 600,
      letterSpacing: "var(--eyebrow-tracking)",
      textTransform: "uppercase"
    }
  }, "Now with Notion AI"), /*#__PURE__*/React.createElement("h1", {
    style: {
      margin: 0,
      fontSize: "var(--display-1-size)",
      fontWeight: 700,
      lineHeight: "var(--display-1-line)",
      letterSpacing: "var(--display-1-tracking)"
    }
  }, "Meet the night shift"), /*#__PURE__*/React.createElement("p", {
    style: {
      margin: 0,
      fontSize: "var(--title-size)",
      lineHeight: 1.5,
      color: "rgba(255,255,255,0.82)",
      maxWidth: 520
    }
  }, "One workspace where your docs, projects and knowledge come together — and an AI that works while you sleep."), /*#__PURE__*/React.createElement("div", {
    style: {
      display: "flex",
      gap: "var(--space-sm)",
      marginTop: 4
    }
  }, /*#__PURE__*/React.createElement(Button, {
    variant: "primary",
    onClick: onGetFree
  }, "Get Notion free"), /*#__PURE__*/React.createElement(Button, {
    variant: "secondary"
  }, "Request a demo"))));
}
function FeatureGrid() {
  const {
    Card,
    Badge
  } = window.NotionDesignSystem_92c28f;
  const features = [{
    accent: "var(--color-accent-purple)",
    label: "Docs",
    title: "Write, plan, organize",
    body: "Build any page, communicate any idea. Beautiful docs that stay in sync with your team."
  }, {
    accent: "var(--color-accent-sky)",
    label: "Projects",
    title: "Ship on schedule",
    body: "Track tasks across teams with timelines, boards and the views that fit how you work."
  }, {
    accent: "var(--color-accent-orange)",
    label: "Wiki",
    title: "One home base",
    body: "Centralize knowledge so the right answer is never more than a search away."
  }];
  return /*#__PURE__*/React.createElement("section", {
    style: {
      maxWidth: 1080,
      margin: "0 auto",
      padding: "88px var(--space-lg)"
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      textAlign: "center",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      gap: 14,
      marginBottom: "var(--space-xxl)"
    }
  }, /*#__PURE__*/React.createElement(Badge, null, "Essential for staying organized"), /*#__PURE__*/React.createElement("h2", {
    style: {
      margin: 0,
      fontSize: "var(--heading-1-size)",
      fontWeight: 700,
      letterSpacing: "var(--heading-1-tracking)",
      color: "var(--color-ink-95)"
    }
  }, "Everything in one place")), /*#__PURE__*/React.createElement("div", {
    style: {
      display: "grid",
      gridTemplateColumns: "repeat(3, 1fr)",
      gap: "var(--space-lg)"
    }
  }, features.map((f, i) => /*#__PURE__*/React.createElement(Card, {
    key: i,
    accent: f.accent,
    accentLabel: f.label
  }, /*#__PURE__*/React.createElement("h3", {
    style: {
      margin: "0 0 8px",
      fontSize: "var(--heading-3-size)",
      fontWeight: 700,
      letterSpacing: "var(--heading-3-tracking)",
      color: "var(--color-ink-95)"
    }
  }, f.title), /*#__PURE__*/React.createElement("p", {
    style: {
      margin: 0,
      fontSize: "var(--body-md-size)",
      lineHeight: 1.5,
      color: "var(--color-ink-secondary)"
    }
  }, f.body)))));
}
function LogoStrip() {
  const names = ["OpenAI", "Figma", "Ramp", "Headspace", "Pixar", "Toyota"];
  return /*#__PURE__*/React.createElement("section", {
    style: {
      background: "var(--color-canvas-soft)",
      padding: "48px var(--space-lg)"
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 1080,
      margin: "0 auto",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      gap: 24
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: "var(--caption-size)",
      color: "var(--color-ink-muted)"
    }
  }, "Trusted by teams at"), /*#__PURE__*/React.createElement("div", {
    style: {
      display: "flex",
      gap: 48,
      flexWrap: "wrap",
      justifyContent: "center"
    }
  }, names.map(n => /*#__PURE__*/React.createElement("span", {
    key: n,
    style: {
      fontSize: 22,
      fontWeight: 700,
      letterSpacing: "-0.5px",
      color: "var(--color-ink-faint)",
      fontFamily: "var(--font-sans)"
    }
  }, n)))));
}
function HomeScreen({
  onGetFree
}) {
  return /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement(HeroBand, {
    onGetFree: onGetFree
  }), /*#__PURE__*/React.createElement(LogoStrip, null), /*#__PURE__*/React.createElement(FeatureGrid, null));
}
Object.assign(window, {
  HomeScreen,
  HeroBand,
  FeatureGrid,
  LogoStrip
});
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/marketing/HomeScreen.jsx", error: String((e && e.message) || e) }); }

// ui_kits/marketing/NavBar.jsx
try { (() => {
/* global React */
const {
  useState
} = React;

// Small decorative sticker tile — a colour-blocked app-icon block from the sticker palette.
function Sticker({
  color,
  glyph,
  size = 44,
  rotate = 0,
  style = {}
}) {
  return /*#__PURE__*/React.createElement("div", {
    style: {
      width: size,
      height: size,
      borderRadius: 12,
      background: color,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      color: "#fff",
      fontWeight: 700,
      fontSize: size * 0.42,
      transform: `rotate(${rotate}deg)`,
      boxShadow: "var(--shadow-1)",
      fontFamily: "var(--font-sans)",
      flex: "none",
      ...style
    }
  }, glyph);
}
function NavBar({
  route,
  onNavigate,
  onGetFree
}) {
  const {
    Button
  } = window.NotionDesignSystem_92c28f;
  const links = [{
    id: "home",
    label: "Product"
  }, {
    id: "home",
    label: "Solutions"
  }, {
    id: "pricing",
    label: "Pricing"
  }, {
    id: "home",
    label: "Download"
  }];
  return /*#__PURE__*/React.createElement("header", {
    style: {
      position: "sticky",
      top: 0,
      zIndex: 20,
      background: "var(--color-canvas)",
      borderBottom: "1px solid var(--color-hairline)",
      padding: "10px var(--space-lg)",
      display: "flex",
      alignItems: "center",
      gap: "var(--space-lg)"
    }
  }, /*#__PURE__*/React.createElement("button", {
    onClick: () => onNavigate("home"),
    style: {
      background: "none",
      border: "none",
      cursor: "pointer",
      display: "flex",
      alignItems: "center",
      gap: 8,
      padding: 0
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: 22,
      fontWeight: 700,
      letterSpacing: "-0.6px",
      color: "var(--color-ink-95)",
      fontFamily: "var(--font-sans)"
    }
  }, "Notion")), /*#__PURE__*/React.createElement("nav", {
    style: {
      display: "flex",
      gap: 4,
      flex: 1
    }
  }, links.map((l, i) => /*#__PURE__*/React.createElement("button", {
    key: i,
    onClick: () => onNavigate(l.id),
    style: {
      background: "none",
      border: "none",
      cursor: "pointer",
      padding: "8px 12px",
      borderRadius: "var(--radius-md)",
      fontFamily: "var(--font-sans)",
      fontSize: "var(--body-sm-size)",
      fontWeight: 500,
      color: route === l.id && l.label === "Pricing" ? "var(--color-primary)" : "var(--color-ink-secondary)"
    }
  }, l.label))), /*#__PURE__*/React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      gap: "var(--space-sm)"
    }
  }, /*#__PURE__*/React.createElement("button", {
    style: {
      background: "none",
      border: "none",
      cursor: "pointer",
      fontFamily: "var(--font-sans)",
      fontSize: "var(--body-sm-size)",
      fontWeight: 500,
      color: "var(--color-ink-secondary)"
    }
  }, "Log in"), /*#__PURE__*/React.createElement(Button, {
    variant: "utility",
    onClick: onGetFree
  }, "Get Notion free")));
}
Object.assign(window, {
  Sticker,
  NavBar
});
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/marketing/NavBar.jsx", error: String((e && e.message) || e) }); }

// ui_kits/marketing/PricingScreen.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
/* global React */

function PricingScreen({
  onGetFree
}) {
  const {
    PricingPlanCard,
    Badge
  } = window.NotionDesignSystem_92c28f;
  const plans = [{
    name: "Free",
    price: "$0",
    period: "free forever",
    blurb: "For individuals organizing their life.",
    features: ["Collaborative workspace", "Integrate Slack, GitHub & more", "Basic page analytics", "7-day page history"]
  }, {
    name: "Plus",
    price: "$10",
    period: "/ seat / month",
    blurb: "A workspace for small teams.",
    featured: true,
    features: ["Everything in Free", "Unlimited blocks for teams", "Unlimited file uploads", "30-day page history", "Up to 100 guests"]
  }, {
    name: "Business",
    price: "$15",
    period: "/ seat / month",
    blurb: "For companies scaling work.",
    features: ["Everything in Plus", "SAML SSO", "Private teamspaces", "Advanced analytics", "90-day page history"]
  }, {
    name: "Enterprise",
    price: "Contact",
    period: "sales",
    blurb: "Advanced controls & support.",
    features: ["Everything in Business", "User provisioning (SCIM)", "Audit log", "Customer success manager", "Unlimited page history"]
  }];
  return /*#__PURE__*/React.createElement("div", {
    style: {
      background: "var(--color-canvas-soft)",
      minHeight: "100%"
    }
  }, /*#__PURE__*/React.createElement("section", {
    style: {
      maxWidth: 1180,
      margin: "0 auto",
      padding: "72px var(--space-lg) 96px"
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      textAlign: "center",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      gap: 16,
      marginBottom: "var(--space-xxl)"
    }
  }, /*#__PURE__*/React.createElement(Badge, null, "Plans for every team"), /*#__PURE__*/React.createElement("h1", {
    style: {
      margin: 0,
      fontSize: "var(--heading-1-size)",
      fontWeight: 700,
      letterSpacing: "var(--heading-1-tracking)",
      color: "var(--color-ink-95)"
    }
  }, "Plans and features"), /*#__PURE__*/React.createElement("p", {
    style: {
      margin: 0,
      fontSize: "var(--body-md-size)",
      color: "var(--color-ink-secondary)",
      maxWidth: 520,
      lineHeight: 1.5
    }
  }, "Start free. Upgrade when your team is ready for more control and history.")), /*#__PURE__*/React.createElement("div", {
    style: {
      display: "grid",
      gridTemplateColumns: "repeat(4, 1fr)",
      gap: "var(--space-md)",
      alignItems: "start"
    }
  }, plans.map((p, i) => /*#__PURE__*/React.createElement(PricingPlanCard, _extends({
    key: i
  }, p, {
    cta: p.name === "Enterprise" ? "Contact sales" : "Get started",
    onSelect: onGetFree
  }))))));
}
function Footer({
  onNavigate
}) {
  const cols = [{
    h: "Product",
    items: ["AI", "Docs", "Wikis", "Projects", "Calendar"]
  }, {
    h: "Download",
    items: ["iOS & Android", "Mac & Windows", "Web Clipper"]
  }, {
    h: "Build",
    items: ["Developers", "Templates", "Integrations"]
  }, {
    h: "Company",
    items: ["About us", "Careers", "Security", "Status"]
  }];
  return /*#__PURE__*/React.createElement("footer", {
    style: {
      background: "var(--color-canvas-soft)",
      borderTop: "1px solid var(--color-hairline)",
      padding: "var(--space-xxl) var(--space-lg)"
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 1080,
      margin: "0 auto",
      display: "grid",
      gridTemplateColumns: "1.5fr repeat(4, 1fr)",
      gap: "var(--space-lg)"
    }
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: 22,
      fontWeight: 700,
      letterSpacing: "-0.6px",
      color: "var(--color-ink-95)",
      fontFamily: "var(--font-sans)"
    }
  }, "Notion")), cols.map(c => /*#__PURE__*/React.createElement("div", {
    key: c.h,
    style: {
      display: "flex",
      flexDirection: "column",
      gap: 10
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: "var(--caption-size)",
      fontWeight: 600,
      color: "var(--color-ink-95)"
    }
  }, c.h), c.items.map(it => /*#__PURE__*/React.createElement("a", {
    key: it,
    href: "#",
    onClick: e => {
      e.preventDefault();
      onNavigate && onNavigate("home");
    },
    style: {
      fontSize: "var(--caption-size)",
      color: "var(--color-ink-secondary)",
      textDecoration: "none"
    }
  }, it))))));
}
Object.assign(window, {
  PricingScreen,
  Footer
});
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/marketing/PricingScreen.jsx", error: String((e && e.message) || e) }); }

__ds_ns.Button = __ds_scope.Button;

__ds_ns.IconButton = __ds_scope.IconButton;

__ds_ns.Avatar = __ds_scope.Avatar;

__ds_ns.Badge = __ds_scope.Badge;

__ds_ns.Toast = __ds_scope.Toast;

__ds_ns.Input = __ds_scope.Input;

__ds_ns.Card = __ds_scope.Card;

__ds_ns.PricingPlanCard = __ds_scope.PricingPlanCard;

})();
