/** Extracts a user-friendly message from an Axios/API error. */
export function getErrorMessage(error) {
  const apiMessage = error?.response?.data?.message;
  if (apiMessage) return apiMessage;
  if (error?.code === 'ECONNABORTED') return 'The request timed out. Please try again.';
  if (error?.message === 'Network Error') {
    return 'Cannot reach the server. Check your connection and try again.';
  }
  return error?.message || 'Something went wrong. Please try again.';
}
