// Mang sang từ Super-Content (server/validation.js) để Super Day không phụ thuộc kho khác.
export class VoiceError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.code = code;
    this.status = status;
  }
}
export const fail = (code, message, status = 400) => new VoiceError(code, message, status);
