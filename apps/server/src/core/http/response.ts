export interface ApiResponseEnvelope<T> {
  success: true;
  data: T;
  meta: ApiResponseMeta;
}

export interface ApiErrorDetail {
  path?: string | number[];
  message: string;
}

export interface ApiErrorEnvelope {
  success: false;
  error: {
    code: string;
    message: string;
    details?: ApiErrorDetail[];
  };
  meta: ApiResponseMeta;
}

export interface ApiResponseMeta {
  requestId: string;
  correlationId: string;
  timestamp: string;
}

export class ApiResponse {
  public static success<T>(data: T, meta: ApiResponseMeta): ApiResponseEnvelope<T> {
    return {
      success: true,
      data,
      meta,
    };
  }

  public static error(
    code: string,
    message: string,
    meta: ApiResponseMeta,
    details?: ApiErrorDetail[]
  ): ApiErrorEnvelope {
    return {
      success: false,
      error: {
        code,
        message,
        details,
      },
      meta,
    };
  }
}
