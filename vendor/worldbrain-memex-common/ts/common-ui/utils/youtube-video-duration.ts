export default async function getYoutubeVideoDuration(document: Document) {
    let video = document.getElementsByTagName('video')[0]
    if (video) {
        let duration = video.duration

        return duration
    }
}
export async function getYoutubeVideoElement(document: Document) {
    let video = document.getElementsByTagName('video')[0]
    if (video) {
        return video
    }
}
