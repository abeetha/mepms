import { type ReactNode, useMemo, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  AppBar,
  Avatar,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  ListSubheader,
  Menu,
  MenuItem,
  Stack,
  Toolbar,
  Typography,
} from '@mui/material';
import AdminPanelSettings from '@mui/icons-material/AdminPanelSettings';
import Assessment from '@mui/icons-material/Assessment';
import Category from '@mui/icons-material/Category';
import Checkroom from '@mui/icons-material/Checkroom';
import ContentCut from '@mui/icons-material/ContentCut';
import Dashboard from '@mui/icons-material/Dashboard';
import FactCheck from '@mui/icons-material/FactCheck';
import FormatSize from '@mui/icons-material/FormatSize';
import Inventory2 from '@mui/icons-material/Inventory2';
import KeyboardArrowDown from '@mui/icons-material/KeyboardArrowDown';
import Layers from '@mui/icons-material/Layers';
import LocalShipping from '@mui/icons-material/LocalShipping';
import Logout from '@mui/icons-material/Logout';
import MenuIcon from '@mui/icons-material/Menu';
import Palette from '@mui/icons-material/Palette';
import People from '@mui/icons-material/People';
import PrecisionManufacturing from '@mui/icons-material/PrecisionManufacturing';
import ReceiptLong from '@mui/icons-material/ReceiptLong';
import Schedule from '@mui/icons-material/Schedule';
import Security from '@mui/icons-material/Security';
import Storefront from '@mui/icons-material/Storefront';
import Straighten from '@mui/icons-material/Straighten';
import ViewList from '@mui/icons-material/ViewList';
import Warehouse from '@mui/icons-material/Warehouse';
import { PERMISSIONS, type PermissionCode } from '../../../features/auth/permissions';
import { useAuth } from '../../../features/auth/useAuth';

const DRAWER_WIDTH = 260;

interface NavItem {
  label: string;
  path: string;
  icon: ReactNode;
  permission?: PermissionCode;
  anyPermissions?: readonly PermissionCode[];
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Overview',
    items: [
      { label: 'Dashboard', path: '/', icon: <Dashboard fontSize="small" /> },
      { label: 'Reports', path: '/reports', icon: <Assessment fontSize="small" />, permission: PERMISSIONS.REPORT_READ },
    ],
  },
  {
    label: 'Master Data',
    items: [
      { label: 'Buyers', path: '/buyers', icon: <Storefront fontSize="small" />, permission: PERMISSIONS.BUYER_READ },
      { label: 'Styles', path: '/styles', icon: <Checkroom fontSize="small" />, permission: PERMISSIONS.STYLE_READ },
      { label: 'Materials', path: '/materials', icon: <Inventory2 fontSize="small" />, permission: PERMISSIONS.MATERIAL_READ },
    ],
  },
  {
    label: 'Reference Data',
    items: [
      {
        label: 'Units of Measurement',
        path: '/units-of-measurement',
        icon: <Straighten fontSize="small" />,
        permission: PERMISSIONS.MASTER_DATA_READ,
      },
      {
        label: 'Product Categories',
        path: '/product-categories',
        icon: <Category fontSize="small" />,
        permission: PERMISSIONS.MASTER_DATA_READ,
      },
      {
        label: 'Material Categories',
        path: '/material-categories',
        icon: <Layers fontSize="small" />,
        permission: PERMISSIONS.MASTER_DATA_READ,
      },
      {
        label: 'Colors',
        path: '/colors',
        icon: <Palette fontSize="small" />,
        permission: PERMISSIONS.MASTER_DATA_READ,
      },
      {
        label: 'Sizes',
        path: '/sizes',
        icon: <FormatSize fontSize="small" />,
        permission: PERMISSIONS.MASTER_DATA_READ,
      },
    ],
  },
  {
    label: 'Commercial & Planning',
    items: [
      { label: 'Customer Orders', path: '/orders', icon: <ReceiptLong fontSize="small" />, permission: PERMISSIONS.ORDER_READ },
      { label: 'Bill of Materials', path: '/bom', icon: <ViewList fontSize="small" />, permission: PERMISSIONS.BOM_READ },
      { label: 'Inventory', path: '/inventory', icon: <Warehouse fontSize="small" />, permission: PERMISSIONS.INVENTORY_READ },
      { label: 'Production Planning', path: '/planning', icon: <Schedule fontSize="small" />, permission: PERMISSIONS.PLANNING_READ },
    ],
  },
  {
    label: 'Production & Quality',
    items: [
      { label: 'Cutting', path: '/cutting', icon: <ContentCut fontSize="small" />, permission: PERMISSIONS.CUTTING_READ },
      { label: 'Sewing', path: '/sewing', icon: <PrecisionManufacturing fontSize="small" />, permission: PERMISSIONS.SEWING_READ },
      { label: 'Quality Control', path: '/quality', icon: <FactCheck fontSize="small" />, permission: PERMISSIONS.QC_READ },
      { label: 'Finished Goods', path: '/finished-goods', icon: <Inventory2 fontSize="small" />, permission: PERMISSIONS.FG_READ },
      { label: 'Shipments', path: '/shipments', icon: <LocalShipping fontSize="small" />, permission: PERMISSIONS.SHIPMENT_READ },
    ],
  },
  {
    label: 'Administration',
    items: [
      { label: 'Users', path: '/users', icon: <People fontSize="small" />, permission: PERMISSIONS.USER_READ },
      { label: 'Roles & Permissions', path: '/roles', icon: <AdminPanelSettings fontSize="small" />, permission: PERMISSIONS.ROLE_READ },
      { label: 'Audit Logs', path: '/audit-logs', icon: <Security fontSize="small" />, permission: PERMISSIONS.AUDIT_READ },
    ],
  },
];

function computeInitials(fullName?: string, username?: string): string {
  const source = (fullName || username || 'U').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function AppShell() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuAnchorEl, setMenuAnchorEl] = useState<HTMLElement | null>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const location = useLocation();
  const navigate = useNavigate();
  const { user, roles, hasPermission, hasAnyPermission, logout } = useAuth();

  const visibleNavGroups = useMemo(() => {
    return NAV_GROUPS.map((group) => ({
      ...group,
      items: group.items.filter((item) => {
        if (item.permission) {
          return hasPermission(item.permission);
        }
        if (item.anyPermissions && item.anyPermissions.length > 0) {
          return hasAnyPermission(item.anyPermissions);
        }
        return true;
      }),
    })).filter((group) => group.items.length > 0);
  }, [hasPermission, hasAnyPermission]);

  const userMenuOpen = Boolean(menuAnchorEl);

  const handleOpenUserMenu = (event: React.MouseEvent<HTMLElement>) => {
    setMenuAnchorEl(event.currentTarget);
  };

  const handleCloseUserMenu = () => {
    setMenuAnchorEl(null);
  };

  const handleLogout = async () => {
    if (isLoggingOut) {
      return;
    }
    setIsLoggingOut(true);
    handleCloseUserMenu();
    try {
      await logout();
      navigate('/login', { replace: true });
    } finally {
      setIsLoggingOut(false);
    }
  };

  const drawerContent = (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <Toolbar sx={{ px: 2.5 }}>
        <Box>
          <Typography variant="h6" color="primary" sx={{ lineHeight: 1.2 }}>
            MEPMS
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Garment Manufacturing ERP
          </Typography>
        </Box>
      </Toolbar>
      <Divider />
      <Box sx={{ flex: 1, overflowY: 'auto', py: 1 }}>
        {visibleNavGroups.map((group) => (
          <List
            key={group.label}
            dense
            subheader={
              <ListSubheader sx={{ bgcolor: 'transparent', fontWeight: 700, fontSize: 11, textTransform: 'uppercase' }}>
                {group.label}
              </ListSubheader>
            }
          >
            {group.items.map((item) => {
              const selected = location.pathname === item.path;
              return (
                <ListItemButton
                  key={item.path}
                  selected={selected}
                  onClick={() => {
                    navigate(item.path);
                    setMobileOpen(false);
                  }}
                  sx={{ mx: 1, borderRadius: 1.5, mb: 0.25 }}
                >
                  <ListItemIcon sx={{ minWidth: 34, color: selected ? 'primary.main' : 'text.secondary' }}>
                    {item.icon}
                  </ListItemIcon>
                  <ListItemText
                    primary={item.label}
                    slotProps={{ primary: { sx: { fontSize: 13.5, fontWeight: selected ? 600 : 500 } } }}
                  />
                </ListItemButton>
              );
            })}
          </List>
        ))}
      </Box>
    </Box>
  );

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh' }}>
      <AppBar
        position="fixed"
        color="inherit"
        elevation={0}
        sx={{
          width: { md: `calc(100% - ${DRAWER_WIDTH}px)` },
          ml: { md: `${DRAWER_WIDTH}px` },
          borderBottom: '1px solid',
          borderColor: 'divider',
        }}
      >
        <Toolbar>
          <IconButton
            edge="start"
            aria-label="Open navigation menu"
            onClick={() => setMobileOpen(!mobileOpen)}
            sx={{ mr: 2, display: { md: 'none' } }}
          >
            <MenuIcon />
          </IconButton>
          <Typography variant="subtitle1" sx={{ flexGrow: 1, fontWeight: 600 }} noWrap>
            Manufacturing ERP &amp; Production Management System
          </Typography>

          {user && (
            <>
              <Button
                id="user-account-menu-button"
                color="inherit"
                onClick={handleOpenUserMenu}
                aria-controls={userMenuOpen ? 'user-account-menu' : undefined}
                aria-haspopup="true"
                aria-expanded={userMenuOpen ? 'true' : undefined}
                aria-label="Account menu"
                endIcon={<KeyboardArrowDown fontSize="small" />}
                sx={{
                  textTransform: 'none',
                  px: 1.25,
                  py: 0.5,
                  borderRadius: 2,
                }}
              >
                <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>
                  <Avatar
                    sx={{
                      width: 30,
                      height: 30,
                      fontSize: 12.5,
                      fontWeight: 700,
                      bgcolor: 'primary.main',
                    }}
                  >
                    {computeInitials(user.fullName, user.username)}
                  </Avatar>
                  <Box sx={{ display: { xs: 'none', sm: 'block' }, textAlign: 'left' }}>
                    <Typography variant="body2" sx={{ fontWeight: 600, lineHeight: 1.2 }}>
                      {user.fullName}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.2 }}>
                      @{user.username}
                    </Typography>
                  </Box>
                </Stack>
              </Button>

              <Menu
                id="user-account-menu"
                anchorEl={menuAnchorEl}
                open={userMenuOpen}
                onClose={handleCloseUserMenu}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                transformOrigin={{ vertical: 'top', horizontal: 'right' }}
                slotProps={{
                  paper: {
                    sx: { minWidth: 260, mt: 1 },
                  },
                }}
              >
                <Box sx={{ px: 2, py: 1.5 }}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
                    {user.fullName}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                    @{user.username}
                  </Typography>
                  {user.email && (
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                      {user.email}
                    </Typography>
                  )}
                  {roles.length > 0 && (
                    <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.5, mt: 1 }}>
                      {roles.map((role) => (
                        <Chip key={role} label={role} size="small" color="primary" variant="outlined" />
                      ))}
                    </Stack>
                  )}
                </Box>
                <Divider />
                <MenuItem onClick={handleLogout} disabled={isLoggingOut}>
                  <ListItemIcon>
                    {isLoggingOut ? <CircularProgress size={16} /> : <Logout fontSize="small" />}
                  </ListItemIcon>
                  <ListItemText primary={isLoggingOut ? 'Signing out...' : 'Sign out'} />
                </MenuItem>
              </Menu>
            </>
          )}
        </Toolbar>
      </AppBar>

      <Box component="nav" aria-label="Main navigation" sx={{ width: { md: DRAWER_WIDTH }, flexShrink: { md: 0 } }}>
        <Drawer
          variant="temporary"
          open={mobileOpen}
          onClose={() => setMobileOpen(false)}
          ModalProps={{ keepMounted: true }}
          sx={{
            display: { xs: 'block', md: 'none' },
            '& .MuiDrawer-paper': { boxSizing: 'border-box', width: DRAWER_WIDTH },
          }}
        >
          {drawerContent}
        </Drawer>
        <Drawer
          variant="permanent"
          open
          sx={{
            display: { xs: 'none', md: 'block' },
            '& .MuiDrawer-paper': { boxSizing: 'border-box', width: DRAWER_WIDTH, borderRightColor: 'divider' },
          }}
        >
          {drawerContent}
        </Drawer>
      </Box>

      <Box
        component="main"
        sx={{
          flexGrow: 1,
          p: 3,
          width: { md: `calc(100% - ${DRAWER_WIDTH}px)` },
          mt: 8,
        }}
      >
        <Outlet />
      </Box>
    </Box>
  );
}
