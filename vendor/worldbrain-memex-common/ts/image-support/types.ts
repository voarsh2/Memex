export interface ImageSupportBackend {
    uploadImage(params: UploadImageParams): Promise<UploadImageResult>
    getImageUrl(params: GetImageUrlParams): GetImageUrlResult
}
export type UploadImageParams = {
    image: Blob | string
    id: string
}
export type UploadImageResult = void
export type GetImageUrlParams = {
    id: string
    env: 'development' | 'staging' | 'production' | string
}
export type GetImageUrlResult = string

export interface ImageSupportInterface {
    uploadImage(params: FrontendUploadImageParams): Promise<UploadImageResult>
    getImageUrl(params: GetImageUrlParams): Promise<GetImageUrlResult>
    generateImageId(): Promise<string>
}
export type FrontendUploadImageParams = {
    id: string
    image: Blob | string // data URI
    normalizedPageUrl?: string
    annotationUrl?: string
}
