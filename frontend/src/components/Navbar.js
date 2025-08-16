import React from "react";
import { AppBar, Toolbar, Typography, Button, Box } from "@mui/material";
import { Link, useLocation } from "react-router-dom";
import {
  Dashboard as DashboardIcon,
  Upload as UploadIcon,
  AccountTree as GraphIcon,
  Analytics as AnalyticsIcon,
} from "@mui/icons-material";

const Navbar = () => {
  const location = useLocation();

  const navItems = [
    { path: "/", label: "AI Graph Parser", icon: <GraphIcon /> },
    { path: "/dashboard", label: "Dashboard", icon: <DashboardIcon /> },
    { path: "/upload", label: "Upload", icon: <UploadIcon /> },
  ];

  return (
    <AppBar position="sticky">
      <Toolbar>
        <Typography variant="h6" component="div" sx={{ flexGrow: 1 }}>
          🚀 AI API Graph Generator
        </Typography>
        <Box sx={{ display: "flex", gap: 1 }}>
          {navItems.map((item) => (
            <Button
              key={item.path}
              color="inherit"
              component={Link}
              to={item.path}
              startIcon={item.icon}
              sx={{
                backgroundColor:
                  location.pathname === item.path
                    ? "rgba(255, 255, 255, 0.1)"
                    : "transparent",
              }}
            >
              {item.label}
            </Button>
          ))}
        </Box>
      </Toolbar>
    </AppBar>
  );
};

export default Navbar;
