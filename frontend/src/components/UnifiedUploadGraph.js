import React, { useState, useEffect, useRef } from "react";
import {
  Container,
  Grid,
  Card,
  CardContent,
  Typography,
  Box,
  Button,
  Alert,
  CircularProgress,
  Paper,
  List,
  ListItem,
  ListItemText,
  ListItemSecondaryAction,
  IconButton,
  Chip,
  Divider,
  LinearProgress,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
} from "@mui/material";
import {
  CloudUpload as UploadIcon,
  Visibility as ViewIcon,
  AccountTree as GraphIcon,
  Business as CompanyIcon,
  Api as ApiIcon,
  Refresh as RefreshIcon,
} from "@mui/icons-material";
import { Network } from "vis-network/standalone/umd/vis-network.min.js";
import axios from "axios";

const UnifiedUploadGraph = () => {
  // Upload state
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [uploadResult, setUploadResult] = useState(null);
  const [uploadError, setUploadError] = useState(null);

  // Companies and graph state
  const [companies, setCompanies] = useState([]);
  const [selectedCompany, setSelectedCompany] = useState(null);
  const [endpoints, setEndpoints] = useState([]);
  const [graphData, setGraphData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [networkInstance, setNetworkInstance] = useState(null);

  const networkRef = useRef(null);

  useEffect(() => {
    fetchCompanies();
  }, []);

  useEffect(() => {
    if (selectedCompany) {
      fetchCompanyData(selectedCompany.id);
    }
  }, [selectedCompany]);

  useEffect(() => {
    if (graphData && networkRef.current) {
      initializeNetwork();
    }
  }, [graphData]);

  const fetchCompanies = async () => {
    try {
      const response = await axios.get("/companies");
      setCompanies(response.data.companies || []);
    } catch (error) {
      console.error("Error fetching companies:", error);
    }
  };

  const fetchCompanyData = async (companyId) => {
    try {
      setLoading(true);
      const [endpointsResponse, graphResponse] = await Promise.all([
        axios.get(`/companies/${companyId}/endpoints`),
        axios.get(`/companies/${companyId}/visualization`),
      ]);

      setEndpoints(endpointsResponse.data.endpoints || []);
      setGraphData(graphResponse.data);
    } catch (error) {
      console.error("Error fetching company data:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleFileSelect = (event) => {
    const file = event.target.files[0];
    setSelectedFile(file);
    setUploadResult(null);
    setUploadError(null);
  };

  const handleUpload = async () => {
    if (!selectedFile) return;

    const formData = new FormData();
    formData.append("file", selectedFile);

    try {
      setUploading(true);
      setUploadError(null);

      const response = await axios.post("/upload", formData, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      });

      setUploadResult(response.data);

      // Refresh companies list after successful upload
      await fetchCompanies();

      // Auto-select the newly created company if possible
      if (companies.length > 0) {
        const latestCompany = companies[companies.length - 1];
        setSelectedCompany(latestCompany);
      }
    } catch (error) {
      console.error("Upload error:", error);
      setUploadError(error.response?.data?.detail || "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const initializeNetwork = () => {
    if (!graphData || !networkRef.current) return;

    const options = {
      layout: {
        improvedLayout: true,
        hierarchical: {
          enabled: true,
          direction: "UD",
          sortMethod: "directed",
          shakeTowards: "roots",
        },
      },
      physics: {
        enabled: true,
        hierarchicalRepulsion: {
          centralGravity: 0.0,
          springLength: 100,
          springConstant: 0.01,
          nodeDistance: 120,
          damping: 0.09,
        },
        maxVelocity: 50,
        minVelocity: 0.1,
        solver: "hierarchicalRepulsion",
        stabilization: {
          enabled: true,
          iterations: 1000,
          updateInterval: 25,
        },
      },
      nodes: {
        shape: "dot",
        size: 25,
        font: {
          size: 14,
          color: "#333333",
        },
        borderWidth: 2,
        shadow: true,
      },
      edges: {
        width: 2,
        color: { inherit: "from" },
        smooth: {
          type: "cubicBezier",
          forceDirection: "vertical",
          roundness: 0.4,
        },
        arrows: {
          to: { enabled: true, scaleFactor: 1, type: "arrow" },
        },
        shadow: true,
      },
      interaction: {
        dragNodes: true,
        dragView: true,
        zoomView: true,
      },
    };

    const network = new Network(networkRef.current, graphData, options);
    setNetworkInstance(network);

    // Add event listeners
    network.on("selectNode", (event) => {
      console.log("Selected node:", event.nodes);
    });

    network.on("selectEdge", (event) => {
      console.log("Selected edge:", event.edges);
    });
  };

  const getFileTypeColor = (filename) => {
    const ext = filename.split(".").pop().toLowerCase();
    switch (ext) {
      case "json":
        return "primary";
      case "pdf":
        return "error";
      case "yaml":
      case "yml":
        return "secondary";
      case "md":
        return "success";
      default:
        return "default";
    }
  };

  return (
    <Container maxWidth="xl">
      <Typography variant="h4" gutterBottom>
        🚀 AI-Powered API Document Parser & Graph Generator
      </Typography>

      <Typography
        variant="subtitle1"
        color="text.secondary"
        gutterBottom
        sx={{ mb: 3 }}
      >
        Upload any document (PDF, JSON, OpenAPI, Markdown) and automatically
        generate company-centric API graphs using AI
      </Typography>

      <Grid container spacing={3}>
        {/* Upload Section */}
        <Grid item xs={12} md={4}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                📁 Upload Document
              </Typography>

              <Box sx={{ mb: 2 }}>
                <input
                  accept=".pdf,.json,.yaml,.yml,.md,.txt,.html"
                  style={{ display: "none" }}
                  id="file-upload"
                  type="file"
                  onChange={handleFileSelect}
                />
                <label htmlFor="file-upload">
                  <Button
                    variant="outlined"
                    component="span"
                    startIcon={<UploadIcon />}
                    fullWidth
                    sx={{ mb: 1 }}
                  >
                    Choose File
                  </Button>
                </label>

                {selectedFile && (
                  <Box sx={{ mt: 1 }}>
                    <Chip
                      label={selectedFile.name}
                      color={getFileTypeColor(selectedFile.name)}
                      size="small"
                    />
                  </Box>
                )}
              </Box>

              <Button
                variant="contained"
                onClick={handleUpload}
                disabled={!selectedFile || uploading}
                fullWidth
                startIcon={
                  uploading ? <CircularProgress size={20} /> : <ApiIcon />
                }
              >
                {uploading ? "Processing with AI..." : "Parse & Generate Graph"}
              </Button>

              {uploadResult && (
                <Alert severity="success" sx={{ mt: 2 }}>
                  ✅ Document processed successfully! Graph generated.
                </Alert>
              )}

              {uploadError && (
                <Alert severity="error" sx={{ mt: 2 }}>
                  {uploadError}
                </Alert>
              )}
            </CardContent>
          </Card>

          {/* Companies List */}
          <Card sx={{ mt: 2 }}>
            <CardContent>
              <Box
                display="flex"
                alignItems="center"
                justifyContent="space-between"
                sx={{ mb: 2 }}
              >
                <Typography variant="h6">
                  🏢 Companies ({companies.length})
                </Typography>
                <IconButton onClick={fetchCompanies} size="small">
                  <RefreshIcon />
                </IconButton>
              </Box>

              {companies.length === 0 ? (
                <Typography color="text.secondary" variant="body2">
                  No companies yet. Upload a document to get started!
                </Typography>
              ) : (
                <List dense>
                  {companies.map((company) => (
                    <ListItem
                      key={company.id}
                      button
                      selected={selectedCompany?.id === company.id}
                      onClick={() => setSelectedCompany(company)}
                      sx={{
                        border: selectedCompany?.id === company.id ? 2 : 1,
                        borderColor:
                          selectedCompany?.id === company.id
                            ? "primary.main"
                            : "divider",
                        borderRadius: 1,
                        mb: 1,
                      }}
                    >
                      <ListItemText
                        primary={company.name}
                        secondary={`${company.document_type} • ${company.source_file}`}
                      />
                      <ListItemSecondaryAction>
                        <IconButton size="small">
                          <ViewIcon />
                        </IconButton>
                      </ListItemSecondaryAction>
                    </ListItem>
                  ))}
                </List>
              )}
            </CardContent>
          </Card>
        </Grid>

        {/* Graph Visualization */}
        <Grid item xs={12} md={8}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                🌐 Company API Graph
              </Typography>

              {!selectedCompany ? (
                <Box
                  display="flex"
                  alignItems="center"
                  justifyContent="center"
                  height={400}
                  bgcolor="grey.50"
                  borderRadius={1}
                >
                  <Typography color="text.secondary">
                    Select a company to view its API graph
                  </Typography>
                </Box>
              ) : loading ? (
                <Box
                  display="flex"
                  alignItems="center"
                  justifyContent="center"
                  height={400}
                >
                  <CircularProgress />
                </Box>
              ) : (
                <Box>
                  <Typography
                    variant="subtitle2"
                    color="text.secondary"
                    sx={{ mb: 2 }}
                  >
                    {selectedCompany.name} • {endpoints.length} endpoints
                  </Typography>
                  <Paper
                    ref={networkRef}
                    sx={{
                      height: 400,
                      border: 1,
                      borderColor: "divider",
                      borderRadius: 1,
                    }}
                  />
                  {graphData && (
                    <Box sx={{ mt: 2 }}>
                      <Typography variant="caption" color="text.secondary">
                        📊 {graphData.stats?.node_count || 0} nodes,{" "}
                        {graphData.stats?.edge_count || 0} relationships,{" "}
                        {graphData.stats?.dependency_count || 0} dependencies
                      </Typography>
                    </Box>
                  )}
                </Box>
              )}
            </CardContent>
          </Card>

          {/* Endpoints List */}
          {selectedCompany && endpoints.length > 0 && (
            <Card sx={{ mt: 2 }}>
              <CardContent>
                <Typography variant="h6" gutterBottom>
                  🔗 API Endpoints
                </Typography>
                <List dense>
                  {endpoints.slice(0, 5).map((endpoint, index) => (
                    <ListItem key={index}>
                      <ListItemText
                        primary={
                          <Box display="flex" alignItems="center" gap={1}>
                            <Chip
                              label={endpoint.method}
                              size="small"
                              color={
                                endpoint.method === "GET"
                                  ? "primary"
                                  : endpoint.method === "POST"
                                  ? "success"
                                  : "secondary"
                              }
                            />
                            <Typography variant="body2" component="span">
                              {endpoint.path}
                            </Typography>
                          </Box>
                        }
                        secondary={endpoint.summary || endpoint.description}
                      />
                      {endpoint.auth_required && (
                        <Chip label="🔒 Auth" size="small" variant="outlined" />
                      )}
                    </ListItem>
                  ))}
                  {endpoints.length > 5 && (
                    <ListItem>
                      <ListItemText
                        primary={
                          <Typography variant="body2" color="text.secondary">
                            ... and {endpoints.length - 5} more endpoints
                          </Typography>
                        }
                      />
                    </ListItem>
                  )}
                </List>
              </CardContent>
            </Card>
          )}
        </Grid>
      </Grid>
    </Container>
  );
};

export default UnifiedUploadGraph;
