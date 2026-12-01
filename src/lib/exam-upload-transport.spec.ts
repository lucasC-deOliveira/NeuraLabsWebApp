import { afterEach, expect, it, vi } from "vitest";
import { uploadExamMultipart } from "./exam-upload-transport";

class FakeExamUploadRequest {
  static current: FakeExamUploadRequest;
  upload = { onload: (): void => undefined };
  responseText = "";
  onprogress = (): void => undefined;
  onload = (): void => undefined;
  onloadend = (): void => undefined;
  constructor() { FakeExamUploadRequest.current = this; }
  open(): void {}
  send(): void {}
  getResponseHeader(): string { return "application/x-ndjson"; }
  append(text: string): void {
    this.responseText += text;
    this.onprogress();
  }
  finish(): void { this.onload(); this.onloadend(); }
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("continues past five minutes while batches report progress and assembles split stream messages", async () => {
  vi.useFakeTimers();
  vi.stubGlobal("XMLHttpRequest", FakeExamUploadRequest);
  const onProgress = vi.fn();
  const response = uploadExamMultipart("/parse", new FormData(), null, {
    onProgress, signal: new AbortController().signal,
  });
  const request = FakeExamUploadRequest.current;
  for (let completed = 1; completed <= 4; completed++) {
    vi.advanceTimersByTime(90_000);
    request.append(JSON.stringify({ progress: { stage: "processing", step: "batches", completed, total: 4 } }));
    request.append("\n");
  }
  request.append('{"result":{"questoes":[]}}\n');
  request.finish();
  expect(await (await response).json()).toEqual({ questoes: [] });
  expect(onProgress).toHaveBeenCalledTimes(4);
});
