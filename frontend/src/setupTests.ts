import "@testing-library/jest-dom/vitest"

const RequestOriginal = globalThis.Request

globalThis.Request = class extends RequestOriginal {
  constructor(input: RequestInfo | URL, init?: RequestInit) {
    super(
      typeof input === "string"
        ? new URL(input, "http://localhost:3000")
        : input,
      init,
    )
  }
}
