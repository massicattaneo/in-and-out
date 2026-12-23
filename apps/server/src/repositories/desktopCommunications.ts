/**
 * Desktop client communications repository: communication history listing, HTML preview rendering
 * for drafts and historical records, and email delivery with persistence.
 */
export { listClientCommunications } from "./desktopCommunications/clientCommunicationHistory.js";
export { renderClientCommunicationPreview } from "./desktopCommunications/communicationPreview.js";
export { sendClientCommunication } from "./desktopCommunications/communicationDispatch.js";
