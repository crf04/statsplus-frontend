// AuthContext for a page rendered signed out. A test hands this module to
// jest.mock, and edits `mockAuth` to sign a reader in.
export const mockAuth = {
  currentUser: null,
  isAuthenticated: false,
  isAdmin: false,
  waitlist: null,
  loading: false,
  error: null,
  signInWithGoogle: jest.fn(),
  logout: jest.fn(),
  getToken: jest.fn(),
};
export const AuthProvider = ({ children }) => children;
export const useAuth = () => mockAuth;
