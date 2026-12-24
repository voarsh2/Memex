import { CoreMemexTheme, MemexThemeVariant, ViewportBreakpoint } from './types'

export function getViewportBreakpoint(
    viewportWidth: number,
): ViewportBreakpoint {
    if (viewportWidth <= 500) {
        return 'mobile'
    }

    if (viewportWidth >= 500 && viewportWidth <= 1000) {
        return 'small'
    }

    if (viewportWidth > 1000) {
        return 'big'
    }

    return 'normal'
}

export function themeSwitch(
    props: { theme: Pick<CoreMemexTheme, 'variant'> },
    variants: { [key in MemexThemeVariant] },
) {
    return variants[props.theme.variant]
}
