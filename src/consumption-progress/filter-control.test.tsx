/** @jest-environment jsdom */
import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { ThemeProvider } from 'styled-components'
import { ConsumptionFilterControl } from '@worldbrain/memex-common/ts/consumption-progress/ui/ConsumptionFilterControl'

jest.mock('@worldbrain/memex-common/ts/common-ui/components/PrimaryAction', () => ({
    PrimaryAction: ({ label, onClick, innerRef, onKeyDown, ...props }: any) =>
        <button ref={innerRef} onClick={onClick} onKeyDown={onKeyDown}
            aria-expanded={props['aria-expanded']}
            aria-haspopup={props['aria-haspopup']}>{label}</button>,
}))
jest.mock('@worldbrain/memex-common/ts/common-ui/components/popout-box', () => ({
    PopoutBox: ({ children }: any) => <>{children}</>,
}))

const theme = { colors: {
    greyScale1: '#111', greyScale3: '#333', greyScale6: '#ccc', prime1: '#8f8',
} }

test('shared progress picker changes and removes the filter through its public callback', () => {
    const onChange = jest.fn()
    const view = (value?: 'in-progress') => (
        <ThemeProvider theme={theme}>
            <ConsumptionFilterControl
                value={value}
                onChange={onChange}
                getRootElement={() => document.body}
            />
        </ThemeProvider>
    )
    const rendered = render(view())
    fireEvent.click(screen.getByRole('button', { name: 'Progress' }))
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'In progress' }))
    expect(onChange).toHaveBeenLastCalledWith('in-progress')
    expect(screen.queryByRole('menu')).toBeNull()

    rendered.rerender(view('in-progress'))
    fireEvent.click(screen.getByRole('button', { name: 'In progress' }))
    expect(screen.getByRole('menuitemradio', { name: 'In progress' }).getAttribute('aria-checked')).toBe('true')
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'All progress' }))
    expect(onChange).toHaveBeenLastCalledWith(undefined)
})

test('shared picker supports keyboard selection and restores trigger focus', () => {
    render(
        <ThemeProvider theme={theme}>
            <ConsumptionFilterControl value="in-progress"
                onChange={jest.fn()} getRootElement={() => document.body} />
        </ThemeProvider>,
    )
    const trigger = screen.getByRole('button', { name: 'In progress' })
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    expect(document.activeElement).toBe(screen.getByRole('menuitemradio', { name: 'In progress' }))
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(screen.getByRole('menuitemradio', { name: 'Completed' }))
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    expect(screen.queryByRole('menu')).toBeNull()
    expect(document.activeElement).toBe(trigger)
})
