import tinycolor from 'tinycolor2'
import {
    RGBAStringToObject,
    RGBAobjectToString,
} from '../../common-ui/components/highlightColorPicker/utils'

export const HIGHLIGHT_COLOR_VAR = '--highlightColor'

type HighlightColorFactory = (
    baseColor: any,
    isPDF?: boolean,
    isLink?: boolean,
) => Partial<CSSStyleDeclaration>

export const getBaseTextHighlightStyles: HighlightColorFactory = (
    baseColor,
    isPDF,
    isLink,
) => {
    if (typeof baseColor === 'string' && baseColor.startsWith('rgb')) {
        baseColor = RGBAStringToObject(baseColor)
    }

    return {
        display: 'inline',
        backgroundColor: isPDF
            ? tinycolor(RGBAobjectToString(baseColor).toString())
                  .darken(30)
                  .toRgbString()
            : RGBAobjectToString(baseColor),
        color: isPDF ? 'transparent' : isLink ? '3366cc' : `black`,
    }
}

export const getSelectedTextHighlightStyles: HighlightColorFactory = (
    baseColor,
    isPDF,
    isLink,
) => {
    if (typeof baseColor === 'string' && baseColor.startsWith('rgb')) {
        baseColor = RGBAStringToObject(baseColor)
    }
    return {
        display: 'inline',
        backgroundColor: isPDF
            ? tinycolor(baseColor).darken(25).toRgbString()
            : RGBAobjectToString(baseColor),
        borderBottom: isPDF
            ? `2px solid ${tinycolor(baseColor).darken(50).toRgbString()}`
            : `2px solid ${tinycolor(baseColor).darken(20).toRgbString()}`,
        color: isPDF ? 'transparent' : isLink ? '3366cc' : `black`,
    }
}

export const getHoveredTextHighlightStyles: HighlightColorFactory = (
    baseColor: any,
    isPDF,
    isLink,
) => {
    if (typeof baseColor === 'string' && baseColor.startsWith('rgb')) {
        baseColor = RGBAStringToObject(baseColor)
    }

    return {
        display: 'inline',
        backgroundColor: isPDF
            ? tinycolor(baseColor).darken(40).toRgbString()
            : tinycolor(baseColor).darken(10).toRgbString(),
        color: isPDF ? 'transparent' : isLink ? '3366cc' : `black`,
    }
}

export const getBaseRectHighlightStyles: HighlightColorFactory = (
    baseColor: any,
    isPDF,
) => ({
    outline: isPDF
        ? `${tinycolor(baseColor).darken(25).toRgbString()} solid 3px`
        : `${RGBAobjectToString(baseColor)} solid 3px`,
})

export const getSelectedRectHighlightStyles: HighlightColorFactory = (
    baseColor: any,
    isPDF,
) => ({
    outline: isPDF
        ? `${tinycolor(baseColor).darken(50).toRgbString()} solid 3px`
        : `${tinycolor(baseColor).darken(20).toRgbString()} solid 3px`,
})

export class ElementStyleManipulator<El extends HTMLElement> {
    constructor(private el: El) {}

    addStyles(styles: Partial<CSSStyleDeclaration>): void {
        for (const [rule, value] of Object.entries(styles)) {
            if (typeof value === 'string') {
                this.el.style[rule] = value
            }
        }
    }

    removeStyles(styles: Partial<CSSStyleDeclaration>): void {
        for (const rule of Object.keys(styles)) {
            if (typeof styles[rule] === 'string') {
                this.el.style[rule] = null
            }
        }
    }

    replaceStyles(
        stylesToDiscard: Partial<CSSStyleDeclaration>,
        stylesToReplace: Partial<CSSStyleDeclaration>,
    ): void {
        this.removeStyles(stylesToDiscard)
        this.addStyles(stylesToReplace)
    }

    containsStyles(styles: Partial<CSSStyleDeclaration>): boolean {
        for (const [rule, value] of Object.entries(styles)) {
            if (this.el.style[rule] !== value) {
                return false
            }
        }
        return true
    }

    setStylesVar(name: string, value: string): void {
        this.el.style.setProperty(name, value)
    }
}
