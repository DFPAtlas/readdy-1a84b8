// Normalize the outgoing response, leaving in-progress form selections untouched.
export function normalizeRsvpAttendance<T extends { response_status: string }>(response: T) {
  if (response.response_status !== 'not_attending') return response;
  return {
    ...response,
    ceremony_attending: false,
    reception_attending: false,
    evening_attending: false,
    welcome_attending: false,
    day_after_attending: false,
    event_responses: [],
  };
}
