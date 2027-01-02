export interface YoutubeServiceOptions {
    createYoutubePlayer(
        elementId: string,
        options: YoutubePlayerOptions,
    ): Promise<YoutubePlayer>
}

export interface YoutubePlayerOptions {
    height: string // weirdly, this is a string containing a number
    width: string // same here
    videoId: string
    playerVars?: { [key: string]: any }
    events?: { [key: string]: (...args: any[]) => void | Promise<void> }
}

export interface YoutubePlayer {
    cueVideoById(video: { videoId: string; startSeconds: number }): void
    playVideo(): void
    pauseVideo(): void
    seekTo(seconds: number, allowSeekAhead: boolean): void
    getCurrentTime(): number // seconds, not ms
    getVideoUrl(): string
    getDuration(): number // seconds, not ms
    getPlayerState?(): number
}
