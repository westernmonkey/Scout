declare module "pdf-parse" {
  interface PdfData {
    text: string;
  }
  function pdf(buffer: Buffer): Promise<PdfData>;
  export default pdf;
}
