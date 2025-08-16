"""
API Documentation Parser and Graph Generator
Main FastAPI server with MCP integration
"""

import os
import json
import logging
from typing import List, Dict, Any, Optional
from pathlib import Path
import asyncio

from fastapi import FastAPI, File, UploadFile, HTTPException, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel
import uvicorn

from docling.document_converter import DocumentConverter
from docling.datamodel.base_models import InputFormat
from docling.datamodel.pipeline_options import PdfPipelineOptions
from docling.pipeline.standard_pdf_pipeline import StandardPdfPipeline

from universal_parser import UniversalParser
from universal_graph_service import UniversalGraphService
from mcp_server import MCPServer

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Initialize FastAPI app
app = FastAPI(
    title="API Documentation Parser",
    description="Parse API documentation and create knowledge graphs",
    version="1.0.0"
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Allow all origins for development
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initialize services
universal_parser = UniversalParser()
graph_service = UniversalGraphService()
mcp_server = MCPServer()

# Data models
class ParseRequest(BaseModel):
    file_type: str
    content: Optional[str] = None
    url: Optional[str] = None

class GraphQuery(BaseModel):
    query: str
    parameters: Optional[Dict[str, Any]] = {}

class ParseResponse(BaseModel):
    success: bool
    message: str
    data: Optional[Dict[str, Any]] = None
    graph_id: Optional[str] = None

# Global storage for processed documents
processed_documents = {}

@app.on_event("startup")
async def startup_event():
    """Initialize services on startup"""
    try:
        await graph_service.initialize()
        logger.info("Universal Graph Service initialized")
        
        # Initialize MCP server
        await mcp_server.initialize()
        logger.info("MCP server initialized")
        
    except Exception as e:
        logger.error(f"Failed to initialize services: {e}")
        raise

@app.on_event("shutdown")
async def shutdown_event():
    """Cleanup on shutdown"""
    await graph_service.close()
    await mcp_server.close()

@app.get("/")
async def root():
    """Health check endpoint"""
    return {"message": "API Documentation Parser is running", "status": "healthy"}

@app.post("/upload", response_model=ParseResponse)
async def upload_file(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...)
):
    """Upload and parse API documentation file"""
    try:
        # Validate file type
        allowed_extensions = ['.json', '.yaml', '.yml', '.pdf', '.md', '.txt']
        file_extension = Path(file.filename).suffix.lower()
        
        if file_extension not in allowed_extensions:
            raise HTTPException(
                status_code=400,
                detail=f"Unsupported file type. Allowed: {allowed_extensions}"
            )
        
        # Read file content
        content = await file.read()
        
        # Save file temporarily for processing
        temp_path = f"/tmp/{file.filename}"
        with open(temp_path, "wb") as f:
            f.write(content)
        
        # Use universal parser for all file types
        try:
            parsed_data = await universal_parser.parse_document(temp_path, file_extension)
        finally:
            # Clean up temp file
            if os.path.exists(temp_path):
                os.remove(temp_path)
        
        # Generate unique ID for this document
        doc_id = f"doc_{len(processed_documents) + 1}"
        processed_documents[doc_id] = {
            "filename": file.filename,
            "type": file_extension,
            "parsed_data": parsed_data,
            "timestamp": asyncio.get_event_loop().time()
        }
        
        # Create company graph in Neo4j in background
        background_tasks.add_task(create_company_graph_from_data, doc_id, parsed_data)
        
        return ParseResponse(
            success=True,
            message=f"File {file.filename} uploaded and parsed successfully",
            data=parsed_data,
            graph_id=doc_id
        )
        
    except Exception as e:
        logger.error(f"Error processing file {file.filename}: {e}")
        raise HTTPException(status_code=500, detail=str(e))

async def parse_pdf_with_docling(content: bytes, filename: str) -> Dict[str, Any]:
    """Parse PDF using docling"""
    try:
        # Save temporary file
        temp_path = f"/tmp/{filename}"
        with open(temp_path, "wb") as f:
            f.write(content)
        
        # Configure pipeline options
        pipeline_options = PdfPipelineOptions()
        pipeline_options.do_ocr = True
        pipeline_options.do_table_structure = True
        
        # Convert document
        result = document_converter.convert(temp_path, pipeline_options=pipeline_options)
        
        # Extract structured data
        parsed_data = {
            "title": result.document.name or filename,
            "content": result.document.export_to_markdown(),
            "metadata": {
                "pages": len(result.document.pages) if hasattr(result.document, 'pages') else 0,
                "format": "PDF",
                "source": filename
            },
            "structure": extract_document_structure(result.document)
        }
        
        # Clean up temp file
        os.remove(temp_path)
        
        return parsed_data
        
    except Exception as e:
        logger.error(f"Error parsing PDF with docling: {e}")
        raise

async def parse_text_document(content: str, filename: str) -> Dict[str, Any]:
    """Parse text/markdown documents"""
    return {
        "title": filename,
        "content": content,
        "metadata": {
            "format": "TEXT",
            "source": filename,
            "length": len(content)
        },
        "structure": extract_text_structure(content)
    }

def extract_document_structure(document) -> Dict[str, Any]:
    """Extract hierarchical structure from docling document"""
    structure = {
        "sections": [],
        "tables": [],
        "figures": [],
        "references": []
    }
    
    # This would be implemented based on docling's document model
    # For now, return basic structure
    return structure

def extract_text_structure(content: str) -> Dict[str, Any]:
    """Extract structure from text content"""
    lines = content.split('\n')
    structure = {
        "headings": [],
        "sections": [],
        "code_blocks": [],
        "links": []
    }
    
    for i, line in enumerate(lines):
        line = line.strip()
        if line.startswith('#'):
            level = len(line) - len(line.lstrip('#'))
            structure["headings"].append({
                "level": level,
                "text": line.lstrip('#').strip(),
                "line": i + 1
            })
        elif line.startswith('```'):
            structure["code_blocks"].append({"line": i + 1})
        elif 'http' in line:
            # Simple URL detection
            import re
            urls = re.findall(r'http[s]?://(?:[a-zA-Z]|[0-9]|[$-_@.&+]|[!*\\(\\),]|(?:%[0-9a-fA-F][0-9a-fA-F]))+', line)
            structure["links"].extend(urls)
    
    return structure

async def create_company_graph_from_data(doc_id: str, parsed_data: Dict[str, Any]):
    """Create company graph from parsed data"""
    try:
        company_id = await graph_service.create_company_graph(doc_id, parsed_data)
        logger.info(f"Company graph created for document {doc_id} with company {company_id}")
        return company_id
    except Exception as e:
        logger.error(f"Error creating company graph for {doc_id}: {e}")

@app.get("/documents")
async def list_documents():
    """List all processed documents"""
    return {
        "documents": [
            {
                "id": doc_id,
                "filename": data["filename"],
                "type": data["type"],
                "timestamp": data["timestamp"]
            }
            for doc_id, data in processed_documents.items()
        ]
    }

@app.get("/documents/{doc_id}")
async def get_document(doc_id: str):
    """Get specific document data"""
    if doc_id not in processed_documents:
        raise HTTPException(status_code=404, detail="Document not found")
    
    return processed_documents[doc_id]

@app.post("/graph/query")
async def query_graph(query: GraphQuery):
    """Execute Cypher query on business graph"""
    try:
        result = await graph_service.execute_query(query.query, query.parameters)
        return {"success": True, "data": result}
    except Exception as e:
        logger.error(f"Graph query error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/companies")
async def list_companies():
    """List all companies in the database"""
    try:
        companies = await graph_service.get_all_companies()
        return {"success": True, "companies": companies}
    except Exception as e:
        logger.error(f"Error listing companies: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/companies/{company_id}/endpoints")
async def get_company_endpoints(company_id: str):
    """Get all endpoints for a company"""
    try:
        endpoints = await graph_service.get_company_endpoints(company_id)
        return {"success": True, "company_id": company_id, "endpoints": endpoints}
    except Exception as e:
        logger.error(f"Error getting company endpoints: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/companies/{company_id}/visualization")
async def get_company_graph_visualization(company_id: str):
    """Get company graph data for visualization"""
    try:
        graph_data = await graph_service.get_company_graph_visualization(company_id)
        return graph_data
    except Exception as e:
        logger.error(f"Visualization error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/parse/openapi")
async def parse_openapi_spec(request: ParseRequest):
    """Parse OpenAPI specification"""
    try:
        if request.content:
            spec = json.loads(request.content)
        elif request.url:
            import requests
            response = requests.get(request.url)
            spec = response.json()
        else:
            raise HTTPException(status_code=400, detail="Either content or url must be provided")
        
        parsed_data = await openapi_parser.parse_openapi(spec)
        
        # Generate unique ID
        doc_id = f"openapi_{len(processed_documents) + 1}"
        processed_documents[doc_id] = {
            "filename": f"openapi_spec_{doc_id}.json",
            "type": ".json",
            "parsed_data": parsed_data,
            "timestamp": asyncio.get_event_loop().time()
        }
        
        # Create company graph
        await create_company_graph_from_data(doc_id, parsed_data)
        
        return ParseResponse(
            success=True,
            message="OpenAPI specification parsed successfully",
            data=parsed_data,
            graph_id=doc_id
        )
        
    except Exception as e:
        logger.error(f"Error parsing OpenAPI spec: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/companies/{company_id}/dependencies")
async def get_company_api_dependencies(company_id: str):
    """Get API dependencies for a company"""
    try:
        dependencies = await graph_service.get_api_dependencies(company_id)
        return {"success": True, "company_id": company_id, "dependencies": dependencies}
    except Exception as e:
        logger.error(f"Dependencies error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.delete("/graph/clear")
async def clear_database():
    """Clear all data from the Neo4j database"""
    try:
        logger.info("Clearing Neo4j database...")
        await graph_service.clear_all_data()
        
        # Also clear local processed documents
        global processed_documents
        processed_documents.clear()
        
        # Reinitialize schema
        await graph_service.setup_universal_schema()
        
        logger.info("Database cleared and schema reinitialized")
        
        return {
            "success": True,
            "message": "Database cleared successfully. Ready for fresh graph creation."
        }
    except Exception as e:
        logger.error(f"Error clearing database: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/graph/stats")
async def get_database_stats():
    """Get database statistics"""
    try:
        # Get node count
        node_result = await graph_service.execute_query("MATCH (n) RETURN count(n) as node_count")
        node_count = node_result[0]['node_count'] if node_result else 0
        
        # Get relationship count
        rel_result = await graph_service.execute_query("MATCH ()-[r]-() RETURN count(r) as rel_count")
        rel_count = rel_result[0]['rel_count'] if rel_result else 0
        
        # Get node types
        types_result = await graph_service.execute_query(
            "MATCH (n) RETURN labels(n)[0] as node_type, count(n) as count ORDER BY count DESC"
        )
        
        # Get relationship types
        rel_types_result = await graph_service.execute_query(
            "MATCH ()-[r]-() RETURN type(r) as rel_type, count(r) as count ORDER BY count DESC"
        )
        
        return {
            "success": True,
            "stats": {
                "total_nodes": node_count,
                "total_relationships": rel_count,
                "processed_documents": len(processed_documents),
                "node_types": types_result,
                "relationship_types": rel_types_result
            }
        }
    except Exception as e:
        logger.error(f"Error getting database stats: {e}")
        raise HTTPException(status_code=500, detail=str(e))

if __name__ == "__main__":
    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=8000,
        reload=True,
        log_level="info"
    )
