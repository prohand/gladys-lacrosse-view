// -----------------------------------------------------------------------------
// Manifest actions: the buttons of the Configuration screen (manifest
// `actions`). The resolved message is shown under the button.
// -----------------------------------------------------------------------------

export const ACTIONS = {
  // Log in with the saved credentials and count the sensors found.
  test_connection(service) {
    return service.testConnection();
  },
};
