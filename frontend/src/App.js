import React, { useState } from "react";
import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import { ThemeProvider, createTheme } from "@mui/material/styles";
import CssBaseline from "@mui/material/CssBaseline";
import { Box } from "@mui/material";

import Navbar from "./components/Navbar";
import Dashboard from "./components/Dashboard";
import DocumentUpload from "./components/DocumentUpload";
import GraphVisualization from "./components/GraphVisualization";
import APIAnalysis from "./components/APIAnalysis";
import UnifiedUploadGraph from "./components/UnifiedUploadGraph";

const theme = createTheme({
  palette: {
    mode: "light",
    primary: {
      main: "#1976d2",
    },
    secondary: {
      main: "#dc004e",
    },
    background: {
      default: "#f5f5f5",
    },
  },
  typography: {
    h4: {
      fontWeight: 600,
    },
    h5: {
      fontWeight: 500,
    },
  },
});

function App() {
  const [documents, setDocuments] = useState([]);
  const [selectedDocument, setSelectedDocument] = useState(null);

  const handleDocumentUploaded = (newDocument) => {
    setDocuments((prev) => [...prev, newDocument]);
  };

  const handleDocumentSelected = (document) => {
    setSelectedDocument(document);
  };

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <Router>
        <Box
          sx={{ display: "flex", flexDirection: "column", minHeight: "100vh" }}
        >
          <Navbar />
          <Box component="main" sx={{ flexGrow: 1, p: 3 }}>
            <Routes>
              <Route
                path="/"
                element={<UnifiedUploadGraph />}
              />
              <Route
                path="/dashboard"
                element={
                  <Dashboard
                    documents={documents}
                    onDocumentSelected={handleDocumentSelected}
                  />
                }
              />
              <Route
                path="/upload"
                element={
                  <DocumentUpload onDocumentUploaded={handleDocumentUploaded} />
                }
              />
              <Route
                path="/graph/:docId"
                element={
                  <GraphVisualization selectedDocument={selectedDocument} />
                }
              />
              <Route
                path="/analysis/:docId"
                element={<APIAnalysis selectedDocument={selectedDocument} />}
              />
            </Routes>
          </Box>
        </Box>
      </Router>
    </ThemeProvider>
  );
}

export default App;
