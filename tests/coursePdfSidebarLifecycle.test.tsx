// @vitest-environment jsdom
import React from "react";
import { describe, expect, it, vi, afterEach } from "vitest";
import { render, cleanup, act } from "@testing-library/react";

const mocks = vi.hoisted(() => {
  const destroyMock = vi.fn();
  const getPageMock = vi.fn(async () => ({
    getViewport: () => ({ width: 400, height: 300, convertToViewportRectangle: () => [0, 0, 10, 10] }),
    render: () => ({ promise: Promise.resolve(), cancel: vi.fn() }),
    getTextContent: async () => ({ items: [] }),
    cleanup: vi.fn(),
  }));
  const getDocumentMock = vi.fn(() => ({
    promise: Promise.resolve({
      numPages: 2,
      getPage: getPageMock,
      destroy: vi.fn(async () => {}),
    }),
    destroy: destroyMock,
  }));
  return { destroyMock, getPageMock, getDocumentMock };
});

vi.mock("pdfjs-dist", () => ({
  GlobalWorkerOptions: { workerSrc: "" },
  getDocument: mocks.getDocumentMock,
}));

vi.mock("pdfjs-dist/build/pdf.worker.min.mjs?url", () => ({ default: "mock-worker.mjs" }));

import { CoursePdfSidebar } from "@/components/viewer/CoursePdfSidebar";

describe("CoursePdfSidebar lifecycle (Critical #1)", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("ne détruit pas le PDFDocumentLoadingTask juste après setPdfDoc", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        arrayBuffer: async () => new Uint8Array([37, 80, 68, 70]).buffer,
      })),
    );

    const { unmount } = render(
      <CoursePdfSidebar
        source={{
          documentId: "11111111-1111-4111-8111-111111111111",
          viewerPdfPath: "user/doc/viewer.pdf",
          title: "Cours Test",
          page: 1,
        }}
        getSignedUrl={async () => "https://example.com/viewer.pdf"}
        followActiveItem
        onToggleFollow={() => {}}
        onClose={() => {}}
      />,
    );

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(mocks.getDocumentMock).toHaveBeenCalledTimes(1);
    expect(mocks.destroyMock).not.toHaveBeenCalled();

    unmount();
    expect(mocks.destroyMock).toHaveBeenCalledTimes(1);
  });
});
