// Hamlet character co-occurrence network data
// Based on characters appearing together in scenes

const HAMLET_DATA = {
    nodes: [
        { id: "Hamlet", group: "royal", mass: 2.5, color: 0xff6b6b },
        { id: "Claudius", group: "royal", mass: 2.0, color: 0x4ecdc4 },
        { id: "Gertrude", group: "royal", mass: 1.8, color: 0x45b7d1 },
        { id: "Polonius", group: "court", mass: 1.7, color: 0x96ceb4 },
        { id: "Laertes", group: "court", mass: 1.5, color: 0xffeaa7 },
        { id: "Ophelia", group: "court", mass: 1.3, color: 0xfd79a8 },
        { id: "Horatio", group: "friend", mass: 1.4, color: 0x6c5ce7 },
        { id: "Rosencrantz", group: "friend", mass: 1.0, color: 0xa29bfe },
        { id: "Guildenstern", group: "friend", mass: 1.0, color: 0xa29bfe },
        { id: "Fortinbras", group: "royal", mass: 1.2, color: 0xe17055 },
        { id: "Ghost", group: "supernatural", mass: 1.1, color: 0x636e72 },
        { id: "Marcellus", group: "guard", mass: 0.8, color: 0x00b894 },
        { id: "Bernardo", group: "guard", mass: 0.7, color: 0x00b894 },
        { id: "Francisco", group: "guard", mass: 0.6, color: 0x00b894 },
        { id: "Osric", group: "court", mass: 0.7, color: 0x96ceb4 }
    ],
    edges: [
        // Main character relationships
        { source: "Hamlet", target: "Claudius", weight: 8 },
        { source: "Hamlet", target: "Gertrude", weight: 6 },
        { source: "Hamlet", target: "Polonius", weight: 5 },
        { source: "Hamlet", target: "Ophelia", weight: 4 },
        { source: "Hamlet", target: "Laertes", weight: 3 },
        { source: "Hamlet", target: "Horatio", weight: 10 },
        { source: "Hamlet", target: "Ghost", weight: 3 },
        { source: "Hamlet", target: "Rosencrantz", weight: 4 },
        { source: "Hamlet", target: "Guildenstern", weight: 4 },
        
        // Royal family
        { source: "Claudius", target: "Gertrude", weight: 7 },
        
        // Polonius family
        { source: "Polonius", target: "Laertes", weight: 3 },
        { source: "Polonius", target: "Ophelia", weight: 4 },
        { source: "Laertes", target: "Ophelia", weight: 2 },
        
        // Court relationships
        { source: "Claudius", target: "Polonius", weight: 5 },
        { source: "Claudius", target: "Laertes", weight: 2 },
        { source: "Gertrude", target: "Polonius", weight: 3 },
        { source: "Gertrude", target: "Ophelia", weight: 2 },
        
        // Friends and spies
        { source: "Rosencrantz", target: "Guildenstern", weight: 6 },
        { source: "Claudius", target: "Rosencrantz", weight: 3 },
        { source: "Claudius", target: "Guildenstern", weight: 3 },
        { source: "Gertrude", target: "Rosencrantz", weight: 2 },
        { source: "Gertrude", target: "Guildenstern", weight: 2 },
        
        // Guards and supernatural
        { source: "Ghost", target: "Marcellus", weight: 2 },
        { source: "Ghost", target: "Bernardo", weight: 2 },
        { source: "Ghost", target: "Horatio", weight: 2 },
        { source: "Marcellus", target: "Bernardo", weight: 3 },
        { source: "Marcellus", target: "Francisco", weight: 2 },
        { source: "Bernardo", target: "Francisco", weight: 2 },
        { source: "Horatio", target: "Marcellus", weight: 2 },
        
        // Other connections
        { source: "Fortinbras", target: "Hamlet", weight: 2 },
        { source: "Fortinbras", target: "Claudius", weight: 1 },
        { source: "Osric", target: "Hamlet", weight: 1 },
        { source: "Osric", target: "Laertes", weight: 1 }
    ]
};

// Alternative: Romeo and Juliet dataset
const ROMEO_JULIET_DATA = {
    nodes: [
        { id: "Romeo", group: "montague", mass: 2.5, color: 0xff6b6b },
        { id: "Juliet", group: "capulet", mass: 2.5, color: 0xfd79a8 },
        { id: "Mercutio", group: "prince", mass: 1.8, color: 0x6c5ce7 },
        { id: "Tybalt", group: "capulet", mass: 1.5, color: 0xe17055 },
        { id: "Benvolio", group: "montague", mass: 1.4, color: 0x4ecdc4 },
        { id: "Friar Lawrence", group: "church", mass: 1.6, color: 0x00b894 },
        { id: "Nurse", group: "capulet", mass: 1.7, color: 0xffeaa7 },
        { id: "Capulet", group: "capulet", mass: 1.8, color: 0x45b7d1 },
        { id: "Lady Capulet", group: "capulet", mass: 1.3, color: 0x96ceb4 },
        { id: "Montague", group: "montague", mass: 1.2, color: 0xa29bfe },
        { id: "Paris", group: "prince", mass: 1.1, color: 0x636e72 },
        { id: "Prince", group: "prince", mass: 1.3, color: 0x2d3436 }
    ],
    edges: [
        { source: "Romeo", target: "Juliet", weight: 8 },
        { source: "Romeo", target: "Mercutio", weight: 6 },
        { source: "Romeo", target: "Benvolio", weight: 7 },
        { source: "Romeo", target: "Friar Lawrence", weight: 4 },
        { source: "Romeo", target: "Tybalt", weight: 3 },
        { source: "Juliet", target: "Nurse", weight: 8 },
        { source: "Juliet", target: "Capulet", weight: 5 },
        { source: "Juliet", target: "Lady Capulet", weight: 4 },
        { source: "Juliet", target: "Friar Lawrence", weight: 3 },
        { source: "Juliet", target: "Paris", weight: 2 },
        { source: "Mercutio", target: "Benvolio", weight: 5 },
        { source: "Mercutio", target: "Tybalt", weight: 2 },
        { source: "Tybalt", target: "Capulet", weight: 3 },
        { source: "Tybalt", target: "Lady Capulet", weight: 2 },
        { source: "Capulet", target: "Lady Capulet", weight: 6 },
        { source: "Capulet", target: "Nurse", weight: 4 },
        { source: "Capulet", target: "Paris", weight: 3 },
        { source: "Prince", target: "Paris", weight: 2 },
        { source: "Prince", target: "Mercutio", weight: 2 },
        { source: "Montague", target: "Benvolio", weight: 3 },
        { source: "Montague", target: "Romeo", weight: 2 }
    ]
};

// Export the datasets
const ShakespeareData = {
    HAMLET: HAMLET_DATA,
    ROMEO_JULIET: ROMEO_JULIET_DATA,
    
    // Get a specific dataset
    getDataset(name = 'HAMLET') {
        return this[name] || this.HAMLET;
    },
    
    // Get dataset with scaled node sizes based on betweenness centrality approximation
    getScaledDataset(name = 'HAMLET', scaleFactor = 1) {
        const data = JSON.parse(JSON.stringify(this.getDataset(name)));
        
        // Scale node masses and add some variety to colors
        data.nodes.forEach(node => {
            node.mass *= scaleFactor;
            // Vary opacity based on importance
            node.opacity = Math.min(0.8, 0.4 + (node.mass * 0.2));
        });
        
        return data;
    }
};