import { isUrlAnEventPage } from '@worldbrain/memex-common/ts/unified-search/utils'

describe('event pages', () => {
    it.each([
        'eventbrite.co.uk/e/some-night-tickets-1',
        'ra.co/events/1234',
        'ticketmaster.co.uk/artist-london/event/37005',
        'meetup.com/a-group/events/3000',
        'meetup.com/a-group/events/qxwzrtyhcqbfc',
        'eventbrite.com.au/e/some-show-123',
        'eventbrite.it/e/some-show-123',
        'https://us02web.zoom.us/webinar/register/WN_x',
        'luma.com/abc123',
        'https://www.facebook.com/events/99/',
    ])('counts %s', (url) => {
        expect(isUrlAnEventPage(url)).toBe(true)
    })

    it.each([
        'camera.com/reviews',
        'sephora.com/item',
        'example.com/meetup.com/a/events/1',
        'meetup.com/help',
        'meetup.com/a-group/events/past',
        'ticketmaster.com/help',
        'zoom.us/pricing',
        'luma.com',
        'facebook.com/someone',
    ])('leaves out %s', (url) => {
        expect(isUrlAnEventPage(url)).toBe(false)
    })
})
